const { deployedConfig } = require('./deployed');
const config = require('./lighthouserc.desktop');

module.exports = deployedConfig(config);
