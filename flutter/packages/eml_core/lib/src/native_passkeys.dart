import 'package:passkeys/authenticator.dart';
import 'package:passkeys/types.dart';
import 'api.dart';
import 'failure.dart';

Json normalizePasskeyOptions(Json options) {
  final result = Json.from(options);
  String unpad(String value) => value.replaceFirst(RegExp(r'=+$'), '');
  result['challenge'] = unpad(result['challenge'] as String);
  for (final field in ['allowCredentials', 'excludeCredentials']) {
    if (result[field] case final List credentials) {
      result[field] = credentials.map((value) {
        final credential = Json.from(value as Map);
        credential['id'] = unpad(credential['id'] as String);
        credential['transports'] ??= <String>[];
        return credential;
      }).toList();
    }
  }
  if (result['user'] case final Map user) {
    result['user'] = {...user, 'id': unpad(user['id'] as String)};
  }
  if (result['authenticatorSelection'] case final Map selection) {
    result['authenticatorSelection'] = {
      ...selection,
      'requireResidentKey': selection['requireResidentKey'] ?? selection['residentKey'] == 'required',
    };
  }
  return result;
}

class NativePasskeys {
  NativePasskeys({PasskeyAuthenticator? authenticator})
      : authenticator = authenticator ?? PasskeyAuthenticator(debugMode: false);
  final PasskeyAuthenticator authenticator;

  Future<Json> register(Json options) async {
    try {
      final response = await authenticator.register(RegisterRequestType.fromJson(normalizePasskeyOptions(options)));
      return response.toJson();
    } on PasskeyAuthCancelledException {
      throw const EmlFailure('CANCELLED');
    }
  }

  Future<Json> confirm(Json options) async {
    if (options['userVerification'] != 'required') {
      throw const EmlFailure('GATE_UNRESOLVED');
    }
    try {
      final response = await authenticator.authenticate(AuthenticateRequestType.fromJson(
        normalizePasskeyOptions(options), preferImmediatelyAvailableCredentials: false,
      ));
      return response.toJson();
    } on PasskeyAuthCancelledException {
      throw const EmlFailure('CANCELLED');
    }
  }

  Future<void> cancel() => authenticator.cancelCurrentAuthenticatorOperation();
}
