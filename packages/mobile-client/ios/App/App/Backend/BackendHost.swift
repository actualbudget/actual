import CommonCrypto
import CryptoKit
import Foundation
import JavaScriptCore

// What the backend needs from the platform besides sqlite: files, the
// network, crypto, text encodings, random numbers, a clock and a log. Each
// function matches an entry of `NativeHost` in
// packages/loot-core/src/platform/server/jsc/native.ts.
enum BackendHost {

    static func install(_ context: JSContextRef, on host: JSObjectRef, runtime: BackendRuntime) {
        JS.set(context, host, "log", JS.function(context) { context, arguments in
            NSLog("[backend] %@: %@", JS.toString(context, arguments[0]), JS.toString(context, arguments[1]))
            return nil
        })
        JS.set(context, host, "now", JS.function(context) { context, _ in
            return JS.number(context, ProcessInfo.processInfo.systemUptime * 1000)
        })
        JS.set(context, host, "randomBytes", JS.function(context) { context, arguments in
            return JS.arrayBuffer(context, try randomBytes(JS.toInt(context, arguments[0])))
        })
        JS.set(context, host, "encodeText", JS.function(context) { context, arguments in
            return JS.arrayBuffer(context, Data(JS.toString(context, arguments[0]).utf8))
        })
        JS.set(context, host, "decodeText", JS.function(context) { context, arguments in
            let text = try decodeText(try JS.toData(context, arguments[0]),
                                      label: JS.toString(context, arguments[1]),
                                      fatal: JSValueToBoolean(context, arguments[2]))
            return JS.string(context, text)
        })
        installFiles(context, on: host)
        installCrypto(context, on: host)
        installFetch(context, on: host, runtime: runtime)
    }

    // MARK: - Files

    private static func installFiles(_ context: JSContextRef, on host: JSObjectRef) {
        let files = JSObjectMake(context, nil, nil)!
        JS.set(context, host, "fs", files)
        let manager = FileManager.default

        func isDirectory(_ path: String) -> Bool {
            var directory: ObjCBool = false
            return manager.fileExists(atPath: path, isDirectory: &directory) && directory.boolValue
        }

        JS.set(context, files, "exists", JS.function(context) { context, arguments in
            return JSValueMakeBoolean(context, manager.fileExists(atPath: JS.toString(context, arguments[0])))
        })
        JS.set(context, files, "isDirectory", JS.function(context) { context, arguments in
            return JSValueMakeBoolean(context, isDirectory(JS.toString(context, arguments[0])))
        })
        JS.set(context, files, "mkdir", JS.function(context) { context, arguments in
            try manager.createDirectory(atPath: JS.toString(context, arguments[0]), withIntermediateDirectories: true)
            return nil
        })
        JS.set(context, files, "listDir", JS.function(context) { context, arguments in
            return JS.array(context, try manager.contentsOfDirectory(atPath: JS.toString(context, arguments[0])))
        })
        JS.set(context, files, "readText", JS.function(context) { context, arguments in
            let url = URL(fileURLWithPath: JS.toString(context, arguments[0]))
            return JS.string(context, try String(contentsOf: url, encoding: .utf8))
        })
        JS.set(context, files, "readBytes", JS.function(context) { context, arguments in
            let url = URL(fileURLWithPath: JS.toString(context, arguments[0]))
            return JS.arrayBuffer(context, try Data(contentsOf: url))
        })
        JS.set(context, files, "write", JS.function(context) { context, arguments in
            let url = URL(fileURLWithPath: JS.toString(context, arguments[0]))
            let data = JSValueIsString(context, arguments[1])
                ? Data(JS.toString(context, arguments[1]).utf8)
                : try JS.toData(context, arguments[1])
            // Written beside the file and moved into place, so a write that
            // is cut short leaves the old contents
            try data.write(to: url, options: .atomic)
            return nil
        })
        JS.set(context, files, "copy", JS.function(context) { context, arguments in
            let destination = JS.toString(context, arguments[1])
            if manager.fileExists(atPath: destination) {
                try manager.removeItem(atPath: destination)
            }
            try manager.copyItem(atPath: JS.toString(context, arguments[0]), toPath: destination)
            return nil
        })
        JS.set(context, files, "remove", JS.function(context) { context, arguments in
            let path = JS.toString(context, arguments[0])
            // Only ever a file or an empty folder: the backend empties a
            // folder itself before removing it
            if isDirectory(path), !(try manager.contentsOfDirectory(atPath: path)).isEmpty {
                throw BackendError("The folder is not empty: \(path)")
            }
            try manager.removeItem(atPath: path)
            return nil
        })
        JS.set(context, files, "modifiedTime", JS.function(context) { context, arguments in
            let attributes = try manager.attributesOfItem(atPath: JS.toString(context, arguments[0]))
            let date = attributes[.modificationDate] as? Date ?? Date()
            return JS.number(context, (date.timeIntervalSince1970 * 1000).rounded())
        })
    }

    // MARK: - Text

    // The labels the backend's importers ask for. As in a browser, "latin1"
    // and "iso-8859-1" mean windows-1252.
    private static let encodings: [String: String.Encoding] = [
        "utf-8": .utf8, "utf8": .utf8,
        "utf-16le": .utf16LittleEndian, "utf-16": .utf16LittleEndian,
        "utf-16be": .utf16BigEndian,
        "latin1": .windowsCP1252, "iso-8859-1": .windowsCP1252, "windows-1252": .windowsCP1252,
        "ascii": .windowsCP1252, "us-ascii": .windowsCP1252
    ]

    private static func encoding(for label: String) throws -> String.Encoding {
        let name = label.trimmingCharacters(in: .whitespaces).lowercased()
        if let known = encodings[name] {
            return known
        }
        let other = CFStringConvertIANACharSetNameToEncoding(name as CFString)
        guard other != kCFStringEncodingInvalidId else {
            throw BackendError("Unknown text encoding: \(label)")
        }
        return String.Encoding(rawValue: CFStringConvertEncodingToNSStringEncoding(other))
    }

    private static func decodeText(_ data: Data, label: String, fatal: Bool) throws -> String {
        let encoding = try encoding(for: label)
        var text: String
        if let strict = String(data: data, encoding: encoding) {
            text = strict
        } else if fatal {
            throw BackendError("The text is not valid \(label)")
        } else {
            // Malformed bytes become replacement characters
            text = String(decoding: data, as: UTF8.self)
        }
        // A byte order mark is not part of the text
        if text.hasPrefix("\u{FEFF}") {
            text.removeFirst()
        }
        return text
    }

    // MARK: - Crypto

    private static func randomBytes(_ count: Int) throws -> Data {
        var data = Data(count: max(count, 0))
        guard !data.isEmpty else {
            return data
        }
        let status = data.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, count, $0.baseAddress!) }
        guard status == errSecSuccess else {
            throw BackendError("No random numbers available")
        }
        return data
    }

    private static func installCrypto(_ context: JSContextRef, on host: JSObjectRef) {
        let crypto = JSObjectMake(context, nil, nil)!
        JS.set(context, host, "crypto", crypto)

        JS.set(context, crypto, "pbkdf2Sha512", JS.function(context) { context, arguments in
            let secret = try JS.toData(context, arguments[0])
            let salt = try JS.toData(context, arguments[1])
            let length = JS.toInt(context, arguments[3])
            var key = Data(count: length)
            let status = key.withUnsafeMutableBytes { keyBytes in
                secret.withUnsafeBytes { secretBytes in
                    salt.withUnsafeBytes { saltBytes in
                        CCKeyDerivationPBKDF(
                            CCPBKDFAlgorithm(kCCPBKDF2),
                            secretBytes.bindMemory(to: CChar.self).baseAddress, secret.count,
                            saltBytes.bindMemory(to: UInt8.self).baseAddress, salt.count,
                            CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA512),
                            UInt32(JS.toInt(context, arguments[2])),
                            keyBytes.bindMemory(to: UInt8.self).baseAddress, length)
                    }
                }
            }
            guard status == kCCSuccess else {
                throw BackendError("Could not derive the key")
            }
            return JS.arrayBuffer(context, key)
        })

        JS.set(context, crypto, "aesGcmEncrypt", JS.function(context) { context, arguments in
            let key = SymmetricKey(data: try JS.toData(context, arguments[0]))
            let nonce = try AES.GCM.Nonce(data: try JS.toData(context, arguments[1]))
            let sealed = try AES.GCM.seal(try JS.toData(context, arguments[2]), using: key, nonce: nonce)
            return JS.arrayBuffer(context, sealed.ciphertext + sealed.tag)
        })

        JS.set(context, crypto, "aesGcmDecrypt", JS.function(context) { context, arguments in
            let key = SymmetricKey(data: try JS.toData(context, arguments[0]))
            let nonce = try AES.GCM.Nonce(data: try JS.toData(context, arguments[1]))
            let data = try JS.toData(context, arguments[2])
            guard data.count >= 16 else {
                throw BackendError("The encrypted data is too short")
            }
            let box = try AES.GCM.SealedBox(nonce: nonce, ciphertext: data.dropLast(16), tag: data.suffix(16))
            return JS.arrayBuffer(context, try AES.GCM.open(box, using: key))
        })
    }

    // MARK: - Network

    private static let session: URLSession = {
        // No cookies or cache are kept: the backend sends its own token
        // with every request
        let configuration = URLSessionConfiguration.ephemeral
        // The default gives up after a minute without data, which is
        // shorter than the app's own long requests (a bank sync)
        configuration.timeoutIntervalForRequest = 600
        return URLSession(configuration: configuration, delegate: FetchDelegate(), delegateQueue: nil)
    }()

    private static func installFetch(_ context: JSContextRef, on host: JSObjectRef, runtime: BackendRuntime) {
        JS.set(context, host, "fetch", JS.function(context) { [unowned runtime] context, arguments in
            guard let options = JSValueToObject(context, arguments[0], nil),
                  let callback = JSValueToObject(context, arguments[1], nil),
                  let url = URL(string: JS.toString(context, JS.get(context, options, "url"))) else {
                throw BackendError("fetch: the address is not a valid URL")
            }
            var request = URLRequest(url: url)
            request.httpMethod = JS.toString(context, JS.get(context, options, "method"))
            if let headers = JSValueToObject(context, JS.get(context, options, "headers"), nil) {
                let names = JSObjectCopyPropertyNames(context, headers)
                for index in 0..<JSPropertyNameArrayGetCount(names) {
                    let name = JSStringCopyCFString(kCFAllocatorDefault, JSPropertyNameArrayGetNameAtIndex(names, index)) as String
                    request.setValue(JS.toString(context, JS.get(context, headers, name)), forHTTPHeaderField: name)
                }
                JSPropertyNameArrayRelease(names)
            }
            let body = JS.get(context, options, "body")
            if JSValueIsString(context, body) {
                request.httpBody = Data(JS.toString(context, body).utf8)
            } else if !JS.isNullish(context, body) {
                request.httpBody = try JS.toData(context, body)
            }

            // Kept alive until the request ends, one way or another
            let global = JSContextGetGlobalContext(context)!
            JSValueProtect(global, callback)
            var isFinished = false
            func finish(_ arguments: (JSContextRef) -> [JSValueRef]) {
                // On the backend thread
                if isFinished {
                    return
                }
                isFinished = true
                JS.call(global, callback, arguments(global))
                JSValueUnprotect(global, callback)
            }

            let task = session.dataTask(with: request) { data, response, error in
                runtime.perform {
                    guard let response = response as? HTTPURLResponse, error == nil else {
                        let message = error?.localizedDescription ?? "The request failed"
                        finish { [JS.string($0, message)] }
                        return
                    }
                    finish { context in
                        let result = JSObjectMake(context, nil, nil)!
                        let headers = JSObjectMake(context, nil, nil)!
                        for (name, value) in response.allHeaderFields {
                            JS.set(context, headers, String(describing: name), JS.string(context, String(describing: value)))
                        }
                        JS.set(context, result, "status", JS.number(context, Double(response.statusCode)))
                        JS.set(context, result, "statusText",
                               JS.string(context, HTTPURLResponse.localizedString(forStatusCode: response.statusCode)))
                        JS.set(context, result, "url", JS.string(context, response.url?.absoluteString ?? url.absoluteString))
                        JS.set(context, result, "headers", headers)
                        JS.set(context, result, "body", JS.arrayBuffer(context, data ?? Data()))
                        return [JSValueMakeNull(context), result]
                    }
                }
            }
            // Read by FetchDelegate, which is asked about redirects
            task.taskDescription = JS.toString(context, JS.get(context, options, "redirect"))
            task.resume()

            // Cancelling: the callback is then never called
            return JS.function(context) { _, _ in
                task.cancel()
                if !isFinished {
                    isFinished = true
                    JSValueUnprotect(global, callback)
                }
                return nil
            }
        })
    }
}

// Answers a server's certificate the way the web view does
private final class FetchDelegate: NSObject, URLSessionTaskDelegate {
    // A "manual" request gets the redirect itself as its response: that is
    // how the backend notices a login page in front of the server
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(task.taskDescription == "manual" ? nil : request)
    }

    func urlSession(_ session: URLSession, didReceive challenge: URLAuthenticationChallenge,
                    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        if let credential = ServerCertificates.credential(for: challenge.protectionSpace) {
            completionHandler(.useCredential, credential)
        } else {
            completionHandler(.performDefaultHandling, nil)
        }
    }
}
