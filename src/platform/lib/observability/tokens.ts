const OBSERVABILITY_TOKENS = Object.freeze({
  ObservabilityService: Symbol('ObservabilityService'),
  ObservabilityCore: Symbol('ObservabilityCore'),
  CorrelationIdProvider: Symbol('CorrelationIdProvider'),
  SessionCorrelation: Symbol('SessionCorrelation'),
  UnseenFailureReporter: Symbol('UnseenFailureReporter'),
} as const);

export default OBSERVABILITY_TOKENS;
