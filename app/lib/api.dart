import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

/// API-ийн алдаа. [message] нь хэрэглэгчид шууд харуулах монгол текст.
class ApiException implements Exception {
  final String message;
  final int? status;

  /// Сервертэй холбогдож чадаагүй (интернэтгүй, сервер унтарсан, хугацаа хэтэрсэн)
  final bool offline;

  const ApiException(this.message, {this.status, this.offline = false});

  @override
  String toString() => message;
}

const offlineMessage = 'Сервертэй холбогдож чадсангүй. Интернэт холболтоо шалгаад дахин оролдоно уу.';

/// /api/app руу хандах цорын ганц client. Token-г secure storage-д хадгална.
/// Token илгээсэн хүсэлт 401 авбал token-г устгаад [onUnauthorized] дуудна.
class ApiClient {
  static const tokenKey = 'buh_user_token';

  /// Нэвтэрсэн хэрэглэгч бөх бол түүний дугаар: интернэтгүй нээхэд ч бөхийн хэсэг гарна. Token-той хамт арилна.
  static const wrestlerKey = 'buh_wrestler';

  /// Сүүлд мэдэгдсэн нэвтрэх дугаар: холбоо солиход хэрэглэгчид хэлнэ. Token-той хамт арилна.
  static const phoneKey = 'buh_phone';
  static const _timeout = Duration(seconds: 15);

  final String baseUrl;
  final FlutterSecureStorage _storage;
  final http.Client _http;
  String? _token;
  int? _wrestlerId;
  String? _phone;
  VoidCallback? onUnauthorized;

  ApiClient({required String baseUrl, FlutterSecureStorage? storage, http.Client? client})
    : baseUrl = baseUrl.replaceAll(RegExp(r'/+$'), ''),
      _storage = storage ?? const FlutterSecureStorage(),
      _http = client ?? http.Client();

  String? get token => _token;
  bool get hasToken => _token != null;
  int? get wrestlerId => _wrestlerId;

  /// null: хараахан мэдэхгүй, хоосон: дугааргүй (Google, Facebook)
  String? get phone => _phone;

  /// Нийтийн зургийн бүтэн хаяг. Зөвхөн /uploads/.
  String? photoUrl(String? path) => path != null && path.startsWith('/uploads/') ? '$baseUrl$path' : null;

  Future<void> loadToken() async {
    try {
      final saved = await _storage.read(key: tokenKey);
      _token = (saved == null || saved.isEmpty) ? null : saved;
      _wrestlerId = _token == null ? null : int.tryParse(await _storage.read(key: wrestlerKey) ?? '');
      _phone = _token == null ? null : await _storage.read(key: phoneKey);
    } catch (_) {
      _token = null;
    }
  }

  Future<void> setToken(String? token) async {
    _token = token;
    await setWrestler(null);
    await setPhone(null);
    await _save(tokenKey, token);
  }

  Future<void> setWrestler(int? id) async {
    _wrestlerId = id;
    await _save(wrestlerKey, id?.toString());
  }

  Future<void> setPhone(String? phone) async {
    _phone = phone;
    await _save(phoneKey, phone);
  }

  Future<void> _save(String key, String? value) async {
    try {
      if (value == null) {
        await _storage.delete(key: key);
      } else {
        await _storage.write(key: key, value: value);
      }
    } catch (_) {
      // Хадгалж чадаагүй ч энэ удаад санах ойд байна
    }
  }

  Future<Object?> get(String path) => _send('GET', path);
  Future<Object?> post(String path, [Object? body]) => _send('POST', path, body);
  Future<Object?> put(String path, [Object? body]) => _send('PUT', path, body);
  Future<Object?> delete(String path, [Object? body]) => _send('DELETE', path, body);

  /// Зурагтай маягт (multipart, "image" талбар). Удаан сүлжээнд зураг илгээхэд хугацаа илүү.
  Future<Object?> upload(String path, Map<String, String> fields, {required String filename, required List<int> image}) => _request(
    http.MultipartRequest('POST', _uri(path))
      ..fields.addAll(fields)
      ..files.add(http.MultipartFile.fromBytes('image', image, filename: filename)),
    path,
    timeout: const Duration(seconds: 90),
  );

  Uri _uri(String path) => Uri.parse('$baseUrl/api/app$path');

  Future<Object?> _send(String method, String path, [Object? body]) {
    final request = http.Request(method, _uri(path));
    if (body != null) {
      request.headers['Content-Type'] = 'application/json; charset=utf-8';
      request.body = jsonEncode(body);
    }
    return _request(request, path);
  }

  Future<Object?> _request(http.BaseRequest request, String path, {Duration timeout = _timeout}) async {
    final sentToken = _token;
    request.headers['Accept'] = 'application/json';
    if (sentToken != null) request.headers['Authorization'] = 'Bearer $sentToken';

    final http.Response res;
    try {
      res = await _http.send(request).then(http.Response.fromStream).timeout(timeout);
    } catch (e) {
      if (kDebugMode) debugPrint('API ${request.method} $path: $e');
      throw const ApiException(offlineMessage, offline: true);
    }

    Object? data;
    try {
      data = jsonDecode(utf8.decode(res.bodyBytes, allowMalformed: true));
    } catch (_) {
      data = null;
    }
    if (res.statusCode >= 200 && res.statusCode < 300) return data;

    // Хүчингүй болсон token: энэ хүсэлтийг илгээсэн token одоо ч хадгалагдсан бол л гаргана
    if (res.statusCode == 401 && sentToken != null && sentToken == _token) {
      await setToken(null);
      onUnauthorized?.call();
    }
    final message = data is Map && data['message'] is String ? data['message'] as String : 'Алдаа гарлаа (${res.statusCode}). Дахин оролдоно уу.';
    throw ApiException(message, status: res.statusCode);
  }
}
