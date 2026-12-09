import type { JSX } from 'react';
import { SubmitHandler, FieldValues } from 'react-hook-form';

import type {
  BlockedReasonProps,
  FormBodyProps,
  FormHeaderProps,
  FormSubmitProps,
  InlineOfflineNoticeProps,
  SubmitAreaProps,
  SubmitControlsProps,
  SubmitHandlerOptions,
  UIFormProps,
} from '@/components/types/ui-form';
import FormProviderBridge from '@/components/ui-form/form-provider-bridge';
import styles from '@/components/ui-form/styles';
import UIOfflineNotice from '@/components/ui-offline-notice';
import UIButton from '@vilnacrm/crm-platform/ui/ui-button';
import UILiveStatus from '@vilnacrm/crm-platform/ui/ui-live-status';
import UITypography from '@vilnacrm/crm-platform/ui/ui-typography';

import FormLead from './form-lead';
import SubmitSpinner from './submit-spinner';
import useFormSubmission from './use-form-submission';
import useUIForm from './use-ui-form';

const NO_STYLES = {};

function buildSubmitHandler<T extends FieldValues>(
  options: SubmitHandlerOptions<T>
): SubmitHandler<T> {
  return async (data) => {
    await options.onSubmit(data);
    if (options.resetOnSuccess) options.methods.reset(options.defaultValues);
  };
}

function SubmitControls({
  submitting,
  isSubmitDisabled,
  blocked,
  submitLabel,
  describedBy,
  buttonRef,
  spacing,
  submitSx = NO_STYLES,
}: SubmitControlsProps): JSX.Element {
  return (
    <UIButton
      ref={buttonRef}
      type="submit"
      loading={submitting}
      loadingPosition="center"
      loadingIndicator={<SubmitSpinner />}
      disabled={isSubmitDisabled}
      aria-disabled={blocked || undefined}
      aria-describedby={describedBy}
      variant="contained"
      sx={[styles.submitButton, spacing === 'tight' && styles.submitButtonTight, submitSx]}
    >
      {submitLabel}
    </UIButton>
  );
}

function BlockedReason({ block }: BlockedReasonProps): JSX.Element | null {
  return block.reason === '' ? null : (
    <UITypography id={block.reasonId} sx={styles.blockedReason}>
      {block.reason}
    </UITypography>
  );
}

function InlineOfflineNotice({ offline, mode }: InlineOfflineNoticeProps): JSX.Element | null {
  return mode === 'inline' ? (
    <UIOfflineNotice
      ref={offline.noticeRef}
      id={offline.noticeId}
      online={offline.online}
      live={false}
    />
  ) : null;
}

function SubmitArea({
  block,
  submit,
  submitting,
  disabled,
  offline,
}: SubmitAreaProps): JSX.Element {
  return (
    <>
      <SubmitControls
        submitting={submitting}
        isSubmitDisabled={disabled}
        blocked={block.blocked}
        submitLabel={submit.submitLabel}
        describedBy={block.describedBy}
        buttonRef={offline.submitRef}
        spacing={submit.submitSpacing}
        submitSx={submit.submitSx}
      />
      <BlockedReason block={block} />
    </>
  );
}

function FormBody<T extends FieldValues>(props: FormBodyProps<T>): JSX.Element {
  const { submit, submitting, offlineNotice } = props;
  const { offline, block, disabled } = useFormSubmission({
    submit,
    submitting,
    handleSubmit: props.handleSubmit,
    onInvalid: props.onInvalid,
    noticeShown: offlineNotice !== 'none',
  });
  return (
    <form noValidate aria-busy={submitting} onSubmit={block.onSubmit}>
      <FormLead
        header={props.header}
        lead={props.lead}
        offline={offline}
        liveOfflineNotice={offlineNotice === 'live'}
      />
      {props.children}
      <InlineOfflineNotice offline={offline} mode={offlineNotice} />
      <SubmitArea
        block={block}
        submit={submit}
        submitting={submitting}
        disabled={disabled}
        offline={offline}
      />
      {props.footer}
      <UILiveStatus message={props.announceSubmitting ? submit.submittingLabel : ''} />
    </form>
  );
}

function headerOf<T extends FieldValues>(props: UIFormProps<T>): FormHeaderProps {
  const { title, subtitle = null, showTitle = true, showSubtitle = true } = props;
  return {
    title,
    subtitle,
    showTitle,
    showSubtitle,
    titleComponent: props.titleComponent,
    titleRef: props.titleRef,
  };
}

function submitOf<T extends FieldValues>(props: UIFormProps<T>): FormSubmitProps {
  const { submitLabel, submittingLabel, isSubmitDisabled = false, submitSpacing } = props;
  return {
    submitLabel,
    submittingLabel,
    isSubmitDisabled,
    blockedReason: props.submitBlockedReason,
    submitSpacing,
    submitRef: props.submitRef,
    submitSx: props.submitSx,
  };
}

export default function UIForm<T extends FieldValues>(props: UIFormProps<T>): JSX.Element {
  const { onSubmit, defaultValues, formOptions = {}, isSubmitting, resetOnSuccess = false } = props;
  const { error = null, notice, errorAction, errorOccurrence } = props;
  const { methods, submitting } = useUIForm<T>({ defaultValues, formOptions, isSubmitting });

  return (
    <FormProviderBridge methods={methods}>
      <FormBody
        handleSubmit={buildSubmitHandler({ onSubmit, methods, defaultValues, resetOnSuccess })}
        onInvalid={props.onInvalid}
        header={headerOf(props)}
        lead={{ error, notice, errorAction, errorOccurrence }}
        submit={submitOf(props)}
        submitting={submitting}
        announceSubmitting={props.submittingAnnouncement ?? submitting}
        footer={props.footer}
        offlineNotice={props.offlineNotice ?? 'live'}
      >
        {props.children}
      </FormBody>
    </FormProviderBridge>
  );
}
