const  {default:TestEnvironment} = require('@jest/environment-jsdom-abstract')
const dom = require('jsdom')
module.exports = class extends TestEnvironment {
  constructor(config, context) {
    super(config, context, dom)
    this.global.testLocation = require("jsdom/lib/generated/idl/Location.js").convert(this.global, this.global.location)
  }
}
