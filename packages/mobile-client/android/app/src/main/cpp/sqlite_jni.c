// sqlite for the backend running in V8 (see BackendSQLite.java, which is the
// only caller). Parameters arrive as a JSON array and rows go back as JSON
// text, so that a statement crosses between Java and native code once
// however many rows it has. Text crosses as UTF-8 bytes, which JNI's own
// strings are not.
#include <jni.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "sqlite3.h"

static JavaVM *vm;
static jclass hostClass;
static jmethodID callFunction;

JNIEXPORT jint JNI_OnLoad(JavaVM *javaVm, void *reserved) {
  vm = javaVm;
  JNIEnv *env;
  if ((*vm)->GetEnv(vm, (void **)&env, JNI_VERSION_1_6) != JNI_OK) return JNI_ERR;
  jclass found = (*env)->FindClass(env, "org/actualbudget/BackendSQLite");
  if (!found) return JNI_ERR;
  hostClass = (*env)->NewGlobalRef(env, found);
  callFunction = (*env)->GetStaticMethodID(env, hostClass, "callFunction", "(I[B)[B");
  return callFunction ? JNI_VERSION_1_6 : JNI_ERR;
}

static void fail(JNIEnv *env, const char *message) {
  (*env)->ThrowNew(env, (*env)->FindClass(env, "java/lang/RuntimeException"), message);
}

// NUL terminated; the caller frees it
static char *toChars(JNIEnv *env, jbyteArray array) {
  jsize count = (*env)->GetArrayLength(env, array);
  char *out = malloc((size_t)count + 1);
  (*env)->GetByteArrayRegion(env, array, 0, count, (jbyte *)out);
  out[count] = 0;
  return out;
}

static jbyteArray toArray(JNIEnv *env, const void *data, size_t length) {
  jbyteArray out = (*env)->NewByteArray(env, (jsize)length);
  if (out) (*env)->SetByteArrayRegion(env, out, 0, (jsize)length, (const jbyte *)data);
  return out;
}

// ---- JSON in: a value that is text, a number, null or a boolean ----

enum { VALUE_NULL, VALUE_INTEGER, VALUE_FLOAT, VALUE_TEXT, VALUE_BOOLEAN, VALUE_OTHER };

typedef struct {
  int type;
  sqlite3_int64 integer;
  double number;
  char *text; // from malloc
  int length;
} Value;

static const char *skipSpace(const char *p) {
  while (*p == ' ' || *p == '\n' || *p == '\t' || *p == '\r') p++;
  return p;
}

static unsigned hex4(const char *p) {
  unsigned code = 0;
  for (int i = 0; i < 4; i++) {
    char c = p[i];
    code = code << 4 | (unsigned)(c <= '9' ? c - '0' : (c | 0x20) - 'a' + 10);
  }
  return code;
}

static char *putUtf8(char *out, unsigned code) {
  if (code < 0x80) {
    *out++ = (char)code;
  } else if (code < 0x800) {
    *out++ = (char)(0xC0 | (code >> 6));
    *out++ = (char)(0x80 | (code & 0x3F));
  } else if (code < 0x10000) {
    *out++ = (char)(0xE0 | (code >> 12));
    *out++ = (char)(0x80 | ((code >> 6) & 0x3F));
    *out++ = (char)(0x80 | (code & 0x3F));
  } else {
    *out++ = (char)(0xF0 | (code >> 18));
    *out++ = (char)(0x80 | ((code >> 12) & 0x3F));
    *out++ = (char)(0x80 | ((code >> 6) & 0x3F));
    *out++ = (char)(0x80 | (code & 0x3F));
  }
  return out;
}

// Reads one value written by JSON.stringify and returns where it ends
static const char *parseValue(const char *p, Value *value) {
  p = skipSpace(p);
  value->text = NULL;
  if (*p == '"') {
    p++;
    const char *end = p;
    while (*end && *end != '"') end += (*end == '\\' && end[1]) ? 2 : 1;
    // Unescaping never makes text longer
    char *text = malloc((size_t)(end - p) + 1);
    char *out = text;
    while (p < end) {
      if (*p != '\\') {
        *out++ = *p++;
        continue;
      }
      p++;
      switch (*p) {
        case 'n': *out++ = '\n'; p++; break;
        case 't': *out++ = '\t'; p++; break;
        case 'r': *out++ = '\r'; p++; break;
        case 'b': *out++ = '\b'; p++; break;
        case 'f': *out++ = '\f'; p++; break;
        case 'u': {
          unsigned code = hex4(p + 1);
          p += 5;
          if (code >= 0xD800 && code < 0xDC00 && p[0] == '\\' && p[1] == 'u') {
            unsigned low = hex4(p + 2);
            if (low >= 0xDC00 && low < 0xE000) {
              code = 0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00);
              p += 6;
            }
          }
          // Half of a pair on its own is not a character
          if (code >= 0xD800 && code < 0xE000) code = 0xFFFD;
          out = putUtf8(out, code);
          break;
        }
        default: *out++ = *p++;
      }
    }
    value->type = VALUE_TEXT;
    value->text = text;
    value->length = (int)(out - text);
    return *end ? end + 1 : end;
  }
  if (strncmp(p, "null", 4) == 0) {
    value->type = VALUE_NULL;
    return p + 4;
  }
  if (*p == '-' || (*p >= '0' && *p <= '9')) {
    char *end;
    double number = strtod(p, &end);
    // Whole numbers are stored as integers, as the other engines do
    if (nearbyint(number) == number && fabs(number) < 9.007199254740992e15) {
      value->type = VALUE_INTEGER;
      value->integer = (sqlite3_int64)number;
    } else {
      value->type = VALUE_FLOAT;
      value->number = number;
    }
    return end;
  }
  value->type = VALUE_BOOLEAN;
  if (strncmp(p, "true", 4) == 0) {
    value->integer = 1;
    return p + 4;
  }
  if (strncmp(p, "false", 5) == 0) {
    value->integer = 0;
    return p + 5;
  }
  // An object or an array, which nothing here takes
  value->type = VALUE_OTHER;
  return p + strlen(p);
}

static int bindParams(sqlite3_stmt *statement, const char *json) {
  const char *p = skipSpace(json);
  if (*p != '[') return 1;
  p++;
  for (int index = 1;; index++) {
    p = skipSpace(p);
    if (*p == ']' || *p == 0) return 1;
    Value value;
    p = parseValue(p, &value);
    switch (value.type) {
      case VALUE_NULL: sqlite3_bind_null(statement, index); break;
      case VALUE_INTEGER: sqlite3_bind_int64(statement, index, value.integer); break;
      case VALUE_FLOAT: sqlite3_bind_double(statement, index, value.number); break;
      case VALUE_TEXT: sqlite3_bind_text(statement, index, value.text, value.length, free); break;
      default: return 0;
    }
    p = skipSpace(p);
    if (*p == ',') p++;
  }
}

// ---- JSON out ----

#define putLiteral(out, text) sqlite3_str_append(out, text, sizeof(text) - 1)

static void putString(sqlite3_str *out, const unsigned char *text, int length) {
  putLiteral(out, "\"");
  int start = 0;
  for (int i = 0; i < length; i++) {
    unsigned char ch = text[i];
    if (ch != '"' && ch != '\\' && ch >= 0x20) continue;
    sqlite3_str_append(out, (const char *)text + start, i - start);
    if (ch < 0x20) sqlite3_str_appendf(out, "\\u%04x", ch);
    else sqlite3_str_appendf(out, "\\%c", ch);
    start = i + 1;
  }
  sqlite3_str_append(out, (const char *)text + start, length - start);
  putLiteral(out, "\"");
}

static void putNumber(sqlite3_str *out, double number) {
  char text[40];
  // JSON has no infinity; a number too large to hold reads back as one
  if (isinf(number) && number > 0) putLiteral(out, "1e999");
  else if (isinf(number)) putLiteral(out, "-1e999");
  else sqlite3_str_append(out, text, snprintf(text, sizeof text, "%.17g", number));
}

static void putInteger(sqlite3_str *out, sqlite3_int64 integer) {
  sqlite3_str_appendf(out, "%lld", integer);
}

static jbyteArray finish(JNIEnv *env, sqlite3_str *out, int isWanted) {
  jbyteArray result = isWanted ? toArray(env, sqlite3_str_value(out), (size_t)sqlite3_str_length(out)) : NULL;
  sqlite3_free(sqlite3_str_finish(out));
  return result;
}

// ---- SQL functions implemented in JavaScript ----

static void userFunction(sqlite3_context *context, int argc, sqlite3_value **argv) {
  JNIEnv *env;
  (*vm)->GetEnv(vm, (void **)&env, JNI_VERSION_1_6);

  sqlite3_str *out = sqlite3_str_new(NULL);
  putLiteral(out, "[");
  for (int i = 0; i < argc; i++) {
    if (i > 0) putLiteral(out, ",");
    switch (sqlite3_value_type(argv[i])) {
      case SQLITE_NULL: putLiteral(out, "null"); break;
      case SQLITE_INTEGER: putInteger(out, sqlite3_value_int64(argv[i])); break;
      case SQLITE_FLOAT: putNumber(out, sqlite3_value_double(argv[i])); break;
      default: putString(out, sqlite3_value_text(argv[i]), sqlite3_value_bytes(argv[i]));
    }
  }
  putLiteral(out, "]");
  jbyteArray arguments = finish(env, out, 1);

  jbyteArray answer = (*env)->CallStaticObjectMethod(
    env, hostClass, callFunction, (jint)(intptr_t)sqlite3_user_data(context), arguments);
  (*env)->DeleteLocalRef(env, arguments);
  if ((*env)->ExceptionCheck(env) || !answer) {
    (*env)->ExceptionClear(env);
    sqlite3_result_error(context, "The SQL function failed", -1);
    return;
  }
  char *json = toChars(env, answer);
  (*env)->DeleteLocalRef(env, answer);
  // An error comes back as "!" and its message
  if (json[0] == '!') {
    sqlite3_result_error(context, json + 1, -1);
    free(json);
    return;
  }
  Value value;
  parseValue(json, &value);
  switch (value.type) {
    case VALUE_INTEGER: sqlite3_result_int64(context, value.integer); break;
    case VALUE_FLOAT: sqlite3_result_double(context, value.number); break;
    case VALUE_TEXT: sqlite3_result_text(context, value.text, value.length, free); break;
    case VALUE_BOOLEAN: sqlite3_result_int(context, (int)value.integer); break;
    default: sqlite3_result_null(context);
  }
  free(json);
}

// ---- databases ----

static sqlite3 *openDatabase(JNIEnv *env, const char *path) {
  sqlite3 *db = NULL;
  // No lock of its own: only the backend thread calls in
  if (sqlite3_open_v2(path, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_NOMUTEX, NULL) != SQLITE_OK) {
    char message[512];
    snprintf(message, sizeof message, "Could not open the database: %s", db ? sqlite3_errmsg(db) : "out of memory");
    sqlite3_close_v2(db);
    fail(env, message);
    return NULL;
  }
  return db;
}

JNIEXPORT jlong JNICALL Java_org_actualbudget_BackendSQLite_nativeOpen(JNIEnv *env, jclass c, jbyteArray pathBytes) {
  char *path = toChars(env, pathBytes);
  sqlite3 *db = openDatabase(env, path);
  free(path);
  return (jlong)(intptr_t)db;
}

JNIEXPORT jlong JNICALL Java_org_actualbudget_BackendSQLite_nativeOpenBytes(JNIEnv *env, jclass c, jbyteArray data) {
  sqlite3 *db = openDatabase(env, ":memory:");
  jsize size = (*env)->GetArrayLength(env, data);
  if (!db || size == 0) return (jlong)(intptr_t)db;
  // sqlite takes ownership of the buffer, so it has to come from its own
  // allocator
  unsigned char *buffer = sqlite3_malloc64((sqlite3_uint64)size);
  if (!buffer) {
    sqlite3_close_v2(db);
    fail(env, "Out of memory");
    return 0;
  }
  (*env)->GetByteArrayRegion(env, data, 0, size, (jbyte *)buffer);
  unsigned flags = SQLITE_DESERIALIZE_FREEONCLOSE | SQLITE_DESERIALIZE_RESIZEABLE;
  if (sqlite3_deserialize(db, "main", buffer, size, size, flags) != SQLITE_OK) {
    sqlite3_close_v2(db);
    fail(env, "Could not load the database from its bytes");
    return 0;
  }
  return (jlong)(intptr_t)db;
}

JNIEXPORT void JNICALL Java_org_actualbudget_BackendSQLite_nativeClose(JNIEnv *env, jclass c, jlong db) {
  // Statements the backend still caches keep the connection alive until
  // they are finalized
  sqlite3_close_v2((sqlite3 *)(intptr_t)db);
}

JNIEXPORT void JNICALL Java_org_actualbudget_BackendSQLite_nativeExec(JNIEnv *env, jclass c, jlong handle, jbyteArray sqlBytes) {
  sqlite3 *db = (sqlite3 *)(intptr_t)handle;
  char *sql = toChars(env, sqlBytes);
  if (sqlite3_exec(db, sql, NULL, NULL, NULL) != SQLITE_OK) fail(env, sqlite3_errmsg(db));
  free(sql);
}

JNIEXPORT jlong JNICALL Java_org_actualbudget_BackendSQLite_nativePrepare(JNIEnv *env, jclass c, jlong handle, jbyteArray sqlBytes) {
  sqlite3 *db = (sqlite3 *)(intptr_t)handle;
  char *sql = toChars(env, sqlBytes);
  sqlite3_stmt *statement = NULL;
  if (sqlite3_prepare_v2(db, sql, -1, &statement, NULL) != SQLITE_OK || !statement) {
    fail(env, sqlite3_errmsg(db));
  }
  free(sql);
  return (jlong)(intptr_t)statement;
}

JNIEXPORT void JNICALL Java_org_actualbudget_BackendSQLite_nativeFinalize(JNIEnv *env, jclass c, jlong statement) {
  sqlite3_finalize((sqlite3_stmt *)(intptr_t)statement);
}

static int bindFrom(JNIEnv *env, sqlite3_stmt *statement, jbyteArray paramBytes) {
  char *params = toChars(env, paramBytes);
  int isBound = bindParams(statement, params);
  free(params);
  if (!isBound) fail(env, "Only text, numbers and null can be bound to a statement");
  return isBound;
}

static void release(sqlite3_stmt *statement) {
  sqlite3_reset(statement);
  sqlite3_clear_bindings(statement);
}

// The rows as a JSON array of objects. A blob is written as {"$b":"hex"},
// and the text then starts with a "B" for the caller to know to look.
JNIEXPORT jbyteArray JNICALL Java_org_actualbudget_BackendSQLite_nativeAll(JNIEnv *env, jclass c, jlong handle, jbyteArray paramBytes) {
  sqlite3_stmt *statement = (sqlite3_stmt *)(intptr_t)handle;
  if (!bindFrom(env, statement, paramBytes)) {
    release(statement);
    return NULL;
  }

  int columns = sqlite3_column_count(statement);
  // Each column's `"name":`, the same in every row
  sqlite3_str *names = sqlite3_str_new(NULL);
  int *ends = malloc(sizeof(int) * (size_t)(columns + 1));
  ends[0] = 0;
  for (int i = 0; i < columns; i++) {
    const char *name = sqlite3_column_name(statement, i);
    putString(names, (const unsigned char *)name, (int)strlen(name));
    putLiteral(names, ":");
    ends[i + 1] = sqlite3_str_length(names);
  }
  const char *prefixes = sqlite3_str_value(names);

  sqlite3_str *out = sqlite3_str_new(NULL);
  putLiteral(out, " [");
  int hasBlob = 0;
  int isFirst = 1;
  int rc;
  while ((rc = sqlite3_step(statement)) == SQLITE_ROW) {
    if (!isFirst) putLiteral(out, ",");
    putLiteral(out, "{");
    isFirst = 0;
    for (int i = 0; i < columns; i++) {
      if (i > 0) putLiteral(out, ",");
      sqlite3_str_append(out, prefixes + ends[i], ends[i + 1] - ends[i]);
      switch (sqlite3_column_type(statement, i)) {
        case SQLITE_INTEGER: putInteger(out, sqlite3_column_int64(statement, i)); break;
        case SQLITE_FLOAT: putNumber(out, sqlite3_column_double(statement, i)); break;
        case SQLITE_TEXT:
          putString(out, sqlite3_column_text(statement, i), sqlite3_column_bytes(statement, i));
          break;
        case SQLITE_BLOB: {
          const unsigned char *bytes = sqlite3_column_blob(statement, i);
          int count = sqlite3_column_bytes(statement, i);
          hasBlob = 1;
          putLiteral(out, "{\"$b\":\"");
          for (int b = 0; b < count; b++) sqlite3_str_appendf(out, "%02x", bytes[b]);
          putLiteral(out, "\"}");
          break;
        }
        default: putLiteral(out, "null");
      }
    }
    putLiteral(out, "}");
  }
  putLiteral(out, "]");
  sqlite3_free(sqlite3_str_finish(names));
  free(ends);
  // sqlite keeps no text when it ran out of memory
  char *text = sqlite3_str_value(out);
  if (hasBlob && text) text[0] = 'B';

  if (rc != SQLITE_DONE) fail(env, sqlite3_errmsg(sqlite3_db_handle(statement)));
  jbyteArray result = finish(env, out, rc == SQLITE_DONE);
  release(statement);
  return result;
}

JNIEXPORT jint JNICALL Java_org_actualbudget_BackendSQLite_nativeRun(JNIEnv *env, jclass c, jlong handle, jbyteArray paramBytes) {
  sqlite3_stmt *statement = (sqlite3_stmt *)(intptr_t)handle;
  if (!bindFrom(env, statement, paramBytes)) {
    release(statement);
    return 0;
  }
  sqlite3 *db = sqlite3_db_handle(statement);
  int rc = sqlite3_step(statement);
  jint changes = sqlite3_changes(db);
  if (rc != SQLITE_DONE && rc != SQLITE_ROW) fail(env, sqlite3_errmsg(db));
  release(statement);
  return changes;
}

JNIEXPORT jbyteArray JNICALL Java_org_actualbudget_BackendSQLite_nativeSerialize(JNIEnv *env, jclass c, jlong handle) {
  sqlite3_int64 size = 0;
  unsigned char *bytes = sqlite3_serialize((sqlite3 *)(intptr_t)handle, "main", &size, 0);
  if (!bytes) {
    fail(env, "Could not read the database into memory");
    return NULL;
  }
  jbyteArray result = toArray(env, bytes, (size_t)size);
  sqlite3_free(bytes);
  return result;
}

// `id` is handed back to BackendSQLite.callFunction with each call
JNIEXPORT void JNICALL Java_org_actualbudget_BackendSQLite_nativeDefineFunction(JNIEnv *env, jclass c, jlong handle, jbyteArray nameBytes, jint arity, jint id) {
  sqlite3 *db = (sqlite3 *)(intptr_t)handle;
  char *name = toChars(env, nameBytes);
  int rc = sqlite3_create_function_v2(
    db, name, arity, SQLITE_UTF8 | SQLITE_DETERMINISTIC, (void *)(intptr_t)id, userFunction, NULL, NULL, NULL);
  free(name);
  if (rc != SQLITE_OK) fail(env, sqlite3_errmsg(db));
}
