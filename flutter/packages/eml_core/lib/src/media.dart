import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'api.dart';
import 'failure.dart';
import 'session.dart';

class ListingMedia {
  ListingMedia(this.session);
  final EmlSession session;

  Future<String?> addPhoto(String listingId, String section) async {
    final ticket = session.scope.capture();
    final image = await ticket.guard(() => ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1920, maxHeight: 1920, imageQuality: 85, requestFullMetadata: false));
    if (image == null) return null;
    final bytes = await ticket.guard(image.readAsBytes);
    final type = imageType(bytes);
    final asset = await session.api.command('register_listing_media', {'p_listing_id': listingId, 'p_section_key': section, 'p_kind': 'photo'});
    final id = asset['asset_id'] as String;
    await ticket.guard(() => _upload(id, type, bytes));
    return id;
  }

  Uri _uri(String id) => Uri.parse('${session.backendUrl}/functions/v1/listing-media/$id');

  Future<void> _upload(String id, String type, Uint8List bytes) async {
    final token = session.client.auth.currentSession?.accessToken;
    if (token == null) throw const EmlFailure('AUTH_REQUIRED');
    final response = await http.post(_uri(id), headers: {
      'Authorization': 'Bearer $token', 'apikey': session.publishableKey, 'Content-Type': type,
    }, body: bytes);
    if (response.statusCode != 200) throw const EmlFailure('TEMPORARILY_UNAVAILABLE');
    final result = Json.from(jsonDecode(response.body) as Map);
    if (result['state'] != 'validated') throw const EmlFailure('VALIDATION_FAILED');
  }

  Future<Uint8List> read(String id) async {
    final ticket = session.scope.capture(authenticated: false);
    final token = session.client.auth.currentSession?.accessToken;
    final response = await ticket.guard(() => http.get(_uri(id), headers: {
      'apikey': session.publishableKey,
      if (token != null) 'Authorization': 'Bearer $token',
    }));
    if (response.statusCode != 200 || response.bodyBytes.length > 10 * 1024 * 1024) throw const EmlFailure('FORBIDDEN_OR_NOT_FOUND');
    return response.bodyBytes;
  }
}

String imageType(Uint8List bytes) {
  if (bytes.isEmpty || bytes.length > 10 * 1024 * 1024) throw const EmlFailure('VALIDATION_FAILED');
  if (bytes.length >= 3 && bytes[0] == 0xff && bytes[1] == 0xd8 && bytes[2] == 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4e && bytes[3] == 0x47) return 'image/png';
  throw const EmlFailure('VALIDATION_FAILED');
}

class ListingPhoto extends StatefulWidget {
  const ListingPhoto({super.key, required this.session, required this.asset, required this.label});
  final EmlSession session;
  final String asset;
  final String label;
  @override
  State<ListingPhoto> createState() => _ListingPhotoState();
}

class _ListingPhotoState extends State<ListingPhoto> {
  late Future<Uint8List> bytes;
  @override
  void initState() { super.initState(); bytes = ListingMedia(widget.session).read(widget.asset); }
  @override
  Widget build(BuildContext context) => FutureBuilder<Uint8List>(future: bytes, builder: (context, state) {
    if (state.hasError) return Text('${widget.label}: image unavailable. Refresh access.');
    if (!state.hasData) return const SizedBox(height: 80, child: Center(child: CircularProgressIndicator()));
    return Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Image.memory(state.data!, height: 220, fit: BoxFit.contain, semanticLabel: widget.label, gaplessPlayback: false));
  });
}
