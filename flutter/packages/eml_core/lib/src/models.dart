import 'api.dart';

class PhotoSection {
  PhotoSection({required this.key, required this.label, this.applicable = true, List<String>? assets}) : assets = assets ?? [];
  final String key;
  final String label;
  final bool applicable;
  final List<String> assets;
  Json toJson() => {'key': key, 'label': label, 'applicable': applicable, 'asset_ids': assets};
  factory PhotoSection.fromJson(Json value) => PhotoSection(
    key: value['key'] as String, label: value['label'] as String,
    applicable: value['applicable'] as bool? ?? true,
    assets: List<String>.from(value['asset_ids'] as List? ?? []),
  );
}

class ListingContent {
  ListingContent({this.category = 'residential', this.propertyType = 'whole_home', this.society = '', this.floor = '', this.description = '', this.pin = '', this.termMonths = 11, this.listerRole = 'owner', this.youtubeUrl = '', List<PhotoSection>? sections}) : sections = sections ?? [];
  String category;
  String propertyType;
  String society;
  String floor;
  String description;
  String pin;
  int? termMonths;
  String listerRole;
  String youtubeUrl;
  List<PhotoSection> sections;

  void setCategory(String value) {
    if (category == value) return;
    category = value;
    propertyType = value == 'residential' ? 'whole_home' : 'office';
    termMonths = value == 'residential' ? 11 : null;
    sections = [];
  }

  List<String> validate({bool submission = false}) {
    final errors = <String>[];
    if (society.trim().isEmpty || description.trim().isEmpty) errors.add('Add the building and description.');
    if (!RegExp(r'^\d{6}$').hasMatch(pin)) errors.add('Enter a six-digit PIN.');
    if (termMonths == null || termMonths! < 1) errors.add('Enter the term in calendar months.');
    if (youtubeUrl.isNotEmpty && !validYoutubeUrl(youtubeUrl)) errors.add('Use a YouTube watch or youtu.be link.');
    for (final section in sections) {
      if (section.assets.length > 2) errors.add('${section.label} allows up to two photos.');
      if (submission && section.applicable && section.assets.isEmpty) errors.add('Add a photo for ${section.label}.');
    }
    if (submission && !sections.any((section) => section.applicable)) errors.add('Add the applicable rooms or areas.');
    return errors;
  }

  Json toJson() => {
    'category': category, 'property_type': propertyType, 'society': society.trim(),
    'floor': floor.trim(), 'description': description.trim(), 'pin': pin,
    'term_months': termMonths, 'lister_role': listerRole,
    'photo_sections': sections.map((section) => section.toJson()).toList(),
    if (youtubeUrl.isNotEmpty) 'youtube_url': youtubeUrl,
  };

  factory ListingContent.fromJson(Json value) => ListingContent(
    category: value['category'] as String? ?? 'residential',
    propertyType: value['property_type'] as String? ?? 'whole_home',
    society: value['society'] as String? ?? '', floor: value['floor'] as String? ?? '',
    description: value['description'] as String? ?? '', pin: value['pin'] as String? ?? '',
    termMonths: value['term_months'] as int?, listerRole: value['lister_role'] as String? ?? 'owner',
    youtubeUrl: value['youtube_url'] as String? ?? '',
    sections: (value['photo_sections'] as List? ?? []).map((value) => PhotoSection.fromJson(Json.from(value as Map))).toList(),
  );
}

bool validYoutubeUrl(String value) {
  final uri = Uri.tryParse(value);
  if (uri == null || uri.scheme != 'https' || uri.userInfo.isNotEmpty || uri.hasPort || uri.hasFragment) return false;
  final id = uri.host == 'youtu.be' && uri.pathSegments.length == 1
      ? uri.pathSegments.single
      : uri.host == 'www.youtube.com' && uri.path == '/watch' && uri.queryParameters.length == 1
          ? uri.queryParameters['v'] : null;
  return id != null && RegExp(r'^[A-Za-z0-9_-]{11}$').hasMatch(id);
}

Json defaultTerms() => {'rent_minor': 0, 'maintenance_minor': 0, 'deposit_minor': 0, 'brokerage_minor': 0, 'currency': 'INR', 'maintenance_included': false, 'available': true};

int? rupeesToMinor(String value) {
  if (!RegExp(r'^\d+(\.\d{1,2})?$').hasMatch(value)) return null;
  final parts = value.split('.');
  return int.parse(parts.first) * 100 + (parts.length == 1 ? 0 : int.parse(parts[1].padRight(2, '0')));
}
