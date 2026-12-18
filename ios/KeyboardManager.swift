//
//  KeyboardManager.swift
//  wanikani
//

import Foundation
import UIKit
import React

// Global flag checked by the swizzled textInputMode getter
private var preferredKeyboardLanguage: String?

@objc(KeyboardManager)
class KeyboardManager: NSObject {

  @objc static func requiresMainQueueSetup() -> Bool {
    return true
  }

  override init() {
    super.init()
    KeyboardManager.performSwizzle()
  }

  // MARK: - Exported methods

  /// Returns true if the user has at least one Japanese keyboard installed.
  @objc func hasJapaneseKeyboard(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      resolve(KeyboardManager.japaneseInputMode != nil)
    }
  }

  @objc func setUseJapaneseKeyboard(
    _ enabled: Bool,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    setPreferredLanguage(enabled ? "ja" : nil, resolver: resolve, rejecter: reject)
  }

  @objc func setPreferredLanguage(
    _ language: String?,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      if preferredKeyboardLanguage != language {
        preferredKeyboardLanguage = language
        // Keep the responder and its selection, including during rapid handoffs.
        Self.findFirstResponderTextField()?.reloadInputViews()
      }
      resolve(true)
    }
  }

  // MARK: - Japanese input mode lookup

  static var japaneseInputMode: UITextInputMode? {
    UITextInputMode.activeInputModes.first { mode in
      mode.primaryLanguage?.starts(with: "ja") == true
    }
  }

  // MARK: - First responder lookup

  private static func findFirstResponderTextField() -> UITextField? {
    // Prefer the foreground-active UIWindowScene first: on multi-display / foldable
    // devices (e.g. iPhone Duo cover <-> inner display transitions), an inactive scene
    // can transiently keep isKeyWindow == true and shadow the active display's UITextField.
    let windowScenes = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
    let activeKeyWindow = windowScenes
      .filter { $0.activationState == .foregroundActive }
      .flatMap { $0.windows }
      .first { $0.isKeyWindow }
    let keyWindow = activeKeyWindow ?? windowScenes
      .flatMap { $0.windows }
      .first { $0.isKeyWindow }
    return findTextField(in: keyWindow)
  }

  private static func findTextField(in view: UIView?) -> UITextField? {
    guard let view = view else { return nil }
    if let textField = view as? UITextField, textField.isFirstResponder {
      return textField
    }
    for subview in view.subviews {
      if let found = findTextField(in: subview) {
        return found
      }
    }
    return nil
  }

  // MARK: - Method swizzling

  private static var hasSwizzled = false

  static func performSwizzle() {
    guard !hasSwizzled else { return }
    hasSwizzled = true

    let originalSelector = #selector(getter: UIResponder.textInputMode)
    let swizzledSelector = #selector(UITextField.km_swizzled_textInputMode)

    // textInputMode is declared on UIResponder, not UITextField.
    // class_getInstanceMethod walks the superclass chain, so originalMethod
    // points to the UIResponder implementation. We must first give UITextField
    // its own copy before exchanging, or we'd corrupt UIResponder's method table.
    guard let swizzledMethod = class_getInstanceMethod(UITextField.self, swizzledSelector),
          let originalMethod = class_getInstanceMethod(UITextField.self, originalSelector) else {
      return
    }

    // class_addMethod succeeds only if UITextField itself doesn't already
    // define textInputMode (i.e., it's inherited from UIResponder).
    let didAdd = class_addMethod(
      UITextField.self,
      originalSelector,
      method_getImplementation(swizzledMethod),
      method_getTypeEncoding(swizzledMethod)
    )

    if didAdd {
      // We just added our swizzled IMP as UITextField's textInputMode.
      // Now point the swizzled selector at the original (superclass) IMP
      // so that km_swizzled_textInputMode() calls the original behavior.
      class_replaceMethod(
        UITextField.self,
        swizzledSelector,
        method_getImplementation(originalMethod),
        method_getTypeEncoding(originalMethod)
      )
    } else {
      // UITextField already overrides textInputMode — safe to exchange.
      method_exchangeImplementations(originalMethod, swizzledMethod)
    }
  }
}

// MARK: - Swizzled textInputMode

extension UITextField {
  @objc func km_swizzled_textInputMode() -> UITextInputMode? {
    if let language = preferredKeyboardLanguage,
       let mode = UITextInputMode.activeInputModes.first(where: {
         $0.primaryLanguage?.hasPrefix(language) == true
       }) {
      return mode
    }
    // Calls the original implementation (selectors were swapped)
    return self.km_swizzled_textInputMode()
  }
}
