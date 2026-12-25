import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
for (const name of ['@clavex/react','@clavex/ui','@clavex/sdk','@clavex/nextauth-provider']) {
 const cjs = require(name);
 const esm = await import(name);
 const keys = Object.keys(cjs).filter(k=>k!=='default');
 assert.ok(keys.length);
 for (const k of keys) assert.equal(typeof esm[k], typeof cjs[k], name+' '+k);
 console.log(name, keys.length, 'ESM/CJS');
}
const {createElement: h} = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {SignInButton} = require('@clavex/ui');
const {ClavexProvider} = require('@clavex/react');
const html = renderToStaticMarkup(h(ClavexProvider,
 {issuer:'https://lab.invalid',clientId:'demo',redirectUri:'https://lab.invalid/cb'},
 h(SignInButton,{disabled:true},'Login')));
assert.match(html, /<button [^>]*disabled[^>]*>Login<\/button>/);
assert.ok(require('node:fs').statSync(require.resolve('@clavex/ui/styles.css')).size);
console.log(process.version,'SSR disabled button + CSS PASS');
