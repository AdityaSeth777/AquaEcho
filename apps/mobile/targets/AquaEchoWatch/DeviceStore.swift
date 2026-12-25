import AquaMotion
import Foundation
import Security

/// The pairing token lives in this watch's keychain and is never copied to another device.
struct DeviceStore: WatchStore {
  struct KeychainError: Error { let status: OSStatus }
  private var item: [CFString: Any] {
    [kSecClass: kSecClassGenericPassword, kSecAttrService: "com.aquaecho.watch", kSecAttrAccount: "token"]
  }

  func token() -> String? {
    var found: CFTypeRef?
    let query = item.merging([kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]) { $1 }
    guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
    return String(data: data, encoding: .utf8)
  }

  func setToken(_ token: String?) throws {
    let removed = SecItemDelete(item as CFDictionary)
    guard removed == errSecSuccess || removed == errSecItemNotFound else { throw KeychainError(status: removed) }
    guard let token else { return }
    let new = item.merging([kSecValueData: Data(token.utf8), kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 }
    let status = SecItemAdd(new as CFDictionary, nil)
    guard status == errSecSuccess else { throw KeychainError(status: status) }
  }

  func settings() -> Data? { UserDefaults.standard.data(forKey: "settings") }
  func setSettings(_ settings: Data?) { UserDefaults.standard.set(settings, forKey: "settings") }
}
