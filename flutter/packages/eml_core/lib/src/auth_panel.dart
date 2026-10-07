import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'api.dart';
import 'failure.dart';
import 'session.dart';

class AuthPanel extends StatefulWidget {
  const AuthPanel({super.key, required this.session});
  final EmlSession session;
  @override
  State<AuthPanel> createState() => _AuthPanelState();
}

class _AuthPanelState extends State<AuthPanel> {
  final phone = TextEditingController();
  final otp = TextEditingController();
  String? error;
  bool busy = false;
  bool awaitingProvider = false;
  Json? intent;
  String? intentKey;
  String? intentPhone;

  @override
  void initState() {
    super.initState();
    if (widget.session.signedIn) restoreAttempt();
  }

  Future<void> restoreAttempt() async {
    try {
      final saved = await widget.session.phoneAttempt();
      if (!mounted || saved == null) return;
      setState(() {
        intentKey = saved['key'] as String;
        intentPhone = saved['phone'] as String;
        phone.text = intentPhone!;
        intent = saved['intent'] == null ? null : Json.from(saved['intent'] as Map);
      });
    } catch (failure) {
      if (mounted) setState(() => error = safeFailure(failure).message);
    }
  }

  Future<void> run(Future<void> Function() action) async {
    if (busy) return;
    setState(() { busy = true; error = null; });
    try { await action(); } catch (failure) {
      if (mounted) setState(() => error = safeFailure(failure).message);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  void dispose() { phone.dispose(); otp.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final session = widget.session;
    return ListView(padding: const EdgeInsets.all(24), children: [
      Text(session.ready ? 'Your account is ready' : 'Secure account setup', style: Theme.of(context).textTheme.headlineSmall),
      const SizedBox(height: 16),
      if (error != null) Text(error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
      if (session.error != null) Text(session.error!.message),
      if (busy || session.loading) const LinearProgressIndicator(semanticsLabel: 'Checking with the server'),
      if (!session.signedIn) ...[
        const Text('Sign in with Google or Apple before verifying your mobile number. Returning users can also use an enrolled passkey.'),
        for (final provider in [OAuthProvider.google, OAuthProvider.apple])
          FilledButton(onPressed: busy || awaitingProvider ? null : () => run(() async {
            await session.signIn(provider);
            if (mounted) setState(() => awaitingProvider = true);
          }), child: Text('Continue with ${provider == OAuthProvider.google ? 'Google' : 'Apple'}')),
        OutlinedButton(onPressed: busy || awaitingProvider ? null : () => run(session.signInWithPasskey), child: const Text('Sign in with passkey')),
        if (awaitingProvider) ...[
          const Text('Finish sign-in in the provider window, or cancel to try again.'),
          TextButton(onPressed: () => run(() async { await session.cancelSignIn(); if (mounted) setState(() => awaitingProvider = false); }), child: const Text('Cancel sign-in')),
        ],
      ] else if (!session.phoneVerified) ...[
        const Text('Verify your mobile number through WhatsApp. Up to three accepted attempts per account and phone per India calendar day, including unsuccessful delivery.'),
        TextField(controller: phone, enabled: !busy && intentKey == null, keyboardType: TextInputType.phone, autofillHints: const [AutofillHints.telephoneNumber], decoration: const InputDecoration(labelText: 'Mobile number including country code', hintText: '+919876543210')),
        FilledButton(onPressed: busy ? null : () => run(() async {
          final normalized = phone.text.trim();
          if (!RegExp(r'^\+[1-9]\d{7,14}$').hasMatch(normalized)) throw const EmlFailure('VALIDATION_FAILED');
          intentKey ??= EmlSession.newIntentKey();
          intentPhone ??= normalized;
          final result = await session.beginPhone(intentPhone!, intentKey!);
          if (mounted) setState(() => intent = result);
        }), child: Text(intentKey == null ? 'Send WhatsApp code' : 'Check original send attempt')),
        if (intent != null) ...[
          Text('Delivery: ${intent!['state']}. Remaining: ${intent!['remaining'] ?? 'check server'}. Reset: ${intent!['reset_at'] ?? 'unavailable'}'),
          TextField(controller: otp, enabled: !busy, keyboardType: TextInputType.number, autofillHints: const [AutofillHints.oneTimeCode], decoration: const InputDecoration(labelText: 'WhatsApp verification code')),
          FilledButton(onPressed: busy ? null : () => run(() async {
            await session.verifyPhone(intent!['intent_id'] as String, otp.text.trim());
            otp.clear();
          }), child: const Text('Verify number')),
          TextButton(onPressed: busy || intent!['state'] == 'unknown' ? null : () => run(() async {
            await session.clearPhoneAttempt();
            if (!mounted) return;
            setState(() { intent = null; intentKey = null; intentPhone = null; otp.clear(); });
          }), child: const Text('Request a new counted attempt')),
        ],
      ] else if (!session.ready) ...[
        const Text('Create a passkey on this account. Your device may use biometrics or its PIN/passcode. Cancelling does not complete setup.'),
        FilledButton(onPressed: busy ? null : () => run(session.enroll), child: const Text('Create passkey')),
        if (busy) TextButton(onPressed: () => session.passkeys.cancel(), child: const Text('Cancel passkey')),
      ] else const Text('Phone and passkey setup are complete. Listing submission still asks for a fresh passkey confirmation.'),
      if (session.signedIn) ...[
        TextButton(onPressed: busy ? null : () => run(session.refresh), child: const Text('Refresh account status')),
        TextButton(onPressed: session.signOut, child: const Text('Sign out')),
      ],
    ]);
  }
}
