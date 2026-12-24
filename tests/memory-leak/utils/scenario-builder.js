const getRequiredUrlEnvVars = (nodeEnv) => {
  const envVarMap = {
    production: ['REACT_APP_PROD_CONTAINER_API_URL'],
    default: ['REACT_APP_PROD_HOST_API_URL'],
  };
  return envVarMap[nodeEnv] || envVarMap.default;
};

class ScenarioBuilder {
  constructor(path) {
    this.path = path;
    for (const envVar of getRequiredUrlEnvVars(process.env.NODE_ENV)) {
      if (!process.env[envVar]) {
        throw new Error(`Missing required environment variable: ${envVar}`);
      }
    }
  }

  url() {
    const requiredUrlEnvVars = getRequiredUrlEnvVars(process.env.NODE_ENV);

    for (const envVar of requiredUrlEnvVars) {
      if (!process.env[envVar]) {
        throw new Error(`Missing required environment variable for URL generation: ${envVar}`);
      }
    }
    const baseUrl =
      process.env.NODE_ENV === 'production'
        ? process.env.REACT_APP_PROD_CONTAINER_API_URL
        : process.env.REACT_APP_PROD_HOST_API_URL;

    return this.path ? `${baseUrl}${this.path}` : baseUrl;
  }

  createScenario(scenarioOptions) {
    return {
      url: () => this.url(),
      ...scenarioOptions,
    };
  }
}

module.exports = ScenarioBuilder;
