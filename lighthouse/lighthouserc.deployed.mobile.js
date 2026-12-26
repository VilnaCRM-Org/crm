const { deployedConfig } = require('./deployed');
const config = require('./lighthouserc.mobile');

module.exports = deployedConfig(config);
