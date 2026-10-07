import 'package:eml_core/eml_core.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

class BrowsePage extends StatefulWidget {
  const BrowsePage({super.key, required this.session, required this.signIn});
  final EmlSession session;
  final VoidCallback signIn;
  @override
  State<BrowsePage> createState() => _BrowsePageState();
}

class _BrowsePageState extends State<BrowsePage> {
  final pin = TextEditingController();
  String? category;
  List<Json> listings = [];
  String? error;
  bool loading = true;
  int request = 0;
  @override
  void initState() { super.initState(); load(); }
  @override
  void dispose() { pin.dispose(); super.dispose(); }
  Future<void> load() async {
    final current = ++request;
    setState(() { loading = true; error = null; listings = []; });
    try {
      final result = await widget.session.api.read<List<dynamic>>('browse_listings', public: true, params: {'p_category': category, 'p_pin': pin.text.isEmpty ? null : pin.text, 'p_limit': 30});
      if (mounted && request == current) setState(() => listings = result.map((value) => Json.from(value as Map)).toList());
    } catch (failure) {
      if (mounted && request == current) setState(() => error = safeFailure(failure).message);
    } finally {
      if (mounted && request == current) setState(() => loading = false);
    }
  }

  Future<void> contact(Json listing) async {
    if (!widget.session.ready) { widget.signIn(); return; }
    try {
      final ticket = widget.session.scope.capture();
      final result = await widget.session.api.read<Map>('resolve_whatsapp_contact', params: {'p_listing_id': listing['listing_id'] ?? listing['id']});
      ticket.check();
      if (!mounted) return;
      final proceed = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
        title: const Text('Continue to WhatsApp?'),
        content: Text(result['disclosure'] as String? ?? 'WhatsApp reveals the recipient number. Opening the conversation does not send a message or confirm a viewing.'),
        actions: [TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Open WhatsApp'))],
      ));
      ticket.check();
      if (proceed != true) return;
      final uri = Uri.parse(result['url'] as String);
      if (uri.scheme != 'https' || uri.host != 'wa.me') throw const EmlFailure('VALIDATION_FAILED');
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened) throw const EmlFailure('TEMPORARILY_UNAVAILABLE');
    } catch (failure) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(safeFailure(failure).message)));
    }
  }

  @override
  Widget build(BuildContext context) => RefreshIndicator(onRefresh: load, child: ListView(padding: const EdgeInsets.all(16), children: [
    DropdownButtonFormField<String?>(initialValue: category, decoration: const InputDecoration(labelText: 'Category'), items: const [DropdownMenuItem(value: null, child: Text('All properties')), DropdownMenuItem(value: 'residential', child: Text('Residential')), DropdownMenuItem(value: 'commercial', child: Text('Commercial'))], onChanged: (value) { category = value; load(); }),
    TextField(controller: pin, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'PIN code (optional)'), onSubmitted: (_) => load()),
    OutlinedButton(onPressed: loading ? null : load, child: const Text('Search / refresh')),
    if (loading) const LinearProgressIndicator(),
    if (error != null) Text(error!),
    if (!loading && error == null && listings.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Text('No approved listings match this search yet.')),
    for (final listing in listings) _card(listing),
  ]));

  Widget _card(Json listing) {
    final content = Json.from((listing['content'] ?? listing['approved_content'] ?? listing) as Map);
    final terms = Json.from((listing['terms'] ?? {}) as Map);
    final sections = (content['photo_sections'] as List? ?? []).cast<Map>();
    final assets = sections.expand((section) => section['asset_ids'] as List? ?? []).cast<String>();
    return Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(content['society'] as String? ?? 'Property', style: Theme.of(context).textTheme.titleLarge),
      Text('${content['property_type'] ?? ''} · Floor ${content['floor'] ?? 'unspecified'} · PIN ${content['pin'] ?? ''}'),
      if (assets.isNotEmpty) ListingPhoto(session: widget.session, asset: assets.first, label: 'Approved property photo'),
      Text(content['description'] as String? ?? ''),
      Text('Rent ₹${((terms['rent_minor'] as num? ?? 0) / 100).toStringAsFixed(2)} / month'),
      Text('Maintenance ${terms['maintenance_included'] == true ? 'included' : '₹${((terms['maintenance_minor'] as num? ?? 0) / 100).toStringAsFixed(2)} extra'}'),
      Text('Deposit ₹${((terms['deposit_minor'] as num? ?? 0) / 100).toStringAsFixed(2)} · Brokerage ₹${((terms['brokerage_minor'] as num? ?? 0) / 100).toStringAsFixed(2)}'),
      Text('Term: ${content['term_months'] ?? 'unspecified'} calendar months · Lister: ${content['lister_role'] ?? 'unspecified'}'),
      FilledButton.tonal(onPressed: () => contact(listing), child: Text(widget.session.ready ? 'Contact on WhatsApp' : 'Sign in to contact')),
    ])));
  }
}
