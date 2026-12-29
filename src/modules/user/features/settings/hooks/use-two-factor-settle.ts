import type {
  TwoFactorSettingsBannerCode,
  TwoFactorFieldError,
} from '@/modules/user/types/two-factor/code';

import type {
  TwoFactorSettingsFailureReason,
  TwoFactorSettingsOutcome,
} from '../types/two-factor/outcome';
import type {
  TwoFactorFailureRow,
  TwoFactorOperationPlan,
  TwoFactorSettingsHookDeps,
  TwoFactorSettingsView,
  TwoFactorSettingsViewState,
  TwoFactorSettle,
} from '../types/two-factor/settings-view';

const BANNERS = new Map<TwoFactorSettingsFailureReason, TwoFactorSettingsBannerCode>([
  ['rate_limited', 'rate_limited'],
  ['forbidden', 'forbidden'],
  ['network', 'transient'],
  ['server', 'transient'],
  ['already_enabled', 'transient'],
  ['not_enabled', 'transient'],
  ['setup_not_initiated', 'transient'],
  ['invalid_code', 'transient'],
  ['reauth_required', 'transient'],
]);

function freshView(view: TwoFactorSettingsView): TwoFactorSettingsViewState {
  return {
    view,
    fieldError: null,
    fieldErrorOccurrence: 0,
    banner: null,
    bannerOccurrence: 0,
    statusCode: null,
  };
}

function show(deps: TwoFactorSettingsHookDeps, view: TwoFactorSettingsView): void {
  deps.apply({ settings: deps.read().settings, view: freshView(view) });
}

function refuse(deps: TwoFactorSettingsHookDeps, fieldError: TwoFactorFieldError): void {
  const { settings, view } = deps.read();
  const fieldErrorOccurrence = view.fieldErrorOccurrence + 1;
  deps.apply({ settings, view: { ...view, fieldError, fieldErrorOccurrence, banner: null } });
}

function keepWithBanner(
  deps: TwoFactorSettingsHookDeps,
  reason: TwoFactorSettingsFailureReason
): void {
  const { settings, view } = deps.read();
  const banner = BANNERS.get(reason);
  if (banner === undefined) return;
  const bannerOccurrence = view.bannerOccurrence + 1;
  deps.apply({ settings, view: { ...view, fieldError: null, banner, bannerOccurrence } });
}

function moveTo(deps: TwoFactorSettingsHookDeps, row: TwoFactorFailureRow): void {
  const { settings, view } = deps.read();
  const { fieldError, statusCode } = row;
  const next = row.view ?? view.view;
  const fieldErrorOccurrence = view.fieldErrorOccurrence + (fieldError === null ? 0 : 1);
  deps.apply({
    settings,
    view: { ...view, view: next, fieldError, fieldErrorOccurrence, banner: null, statusCode },
  });
  if (row.record !== null) deps.recordStatus(row.record);
}

function settle(
  deps: TwoFactorSettingsHookDeps,
  outcome: TwoFactorSettingsOutcome,
  plan: TwoFactorOperationPlan
): void {
  if (outcome.kind === 'changed') {
    const view = { ...freshView(plan.view), statusCode: plan.statusCode };
    deps.apply({ settings: outcome.settings, view });
    if (plan.record !== null) deps.recordStatus(plan.record);
    return;
  }
  const row = plan.failures.get(outcome.reason);
  if (row === undefined) keepWithBanner(deps, outcome.reason);
  else moveTo(deps, row);
}

export default function useTwoFactorSettle(deps: TwoFactorSettingsHookDeps): TwoFactorSettle {
  return {
    settle: (outcome, plan) => settle(deps, outcome, plan),
    show: (view) => show(deps, view),
    refuse: (fieldError) => refuse(deps, fieldError),
  };
}
