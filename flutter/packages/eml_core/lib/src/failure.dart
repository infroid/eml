class EmlFailure implements Exception {
  const EmlFailure(this.code);
  final String code;

  String get message => switch (code) {
    'AUTH_REQUIRED' => 'Sign in to continue.',
    'SETUP_REQUIRED' => 'Finish phone verification and passkey setup first.',
    'FORBIDDEN_OR_NOT_FOUND' => 'This item is unavailable or your access changed. Refresh to continue.',
    'STALE_VERSION' => 'This listing changed. Refresh and review the latest version.',
    'VALIDATION_FAILED' => 'Check the required fields and photos.',
    'QUOTA_EXCEEDED' => 'Your current plan has no remaining listing slots.',
    'OTP_BUDGET_EXCEEDED' => 'Your daily verification allowance is used. Wait for the server reset time.',
    'DELIVERY_UNKNOWN' => 'Delivery is unconfirmed. Check the existing attempt before requesting another code.',
    'GATE_UNRESOLVED' => 'This service is awaiting approved configuration and is unavailable.',
    'CANCELLED' => 'Cancelled. Nothing was confirmed.',
    'SESSION_CHANGED' => 'Your account changed. Start again with the current account.',
    'SECURE_STORAGE_UNAVAILABLE' => 'Secure storage is locked or unavailable. Unlock your device and restart the app.',
    'OUTCOME_UNKNOWN' => 'The result is unconfirmed. Retry the original request; do not start a second action.',
    'PROOF_REQUIRED' || 'PROOF_EXPIRED' || 'PROOF_MISMATCH' => 'A fresh passkey confirmation is required.',
    _ => 'The request could not be completed. Refresh and try again.',
  };

  @override
  String toString() => message;
}

EmlFailure safeFailure(Object error) => error is EmlFailure
    ? error
    : const EmlFailure('TEMPORARILY_UNAVAILABLE');
