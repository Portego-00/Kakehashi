import type { TextInputInstance } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import SegmentedControl from "@react-native-segmented-control/segmented-control";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  type KeyboardEvent,
  type LayoutChangeEvent,
  LayoutAnimation,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  UIManager,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import WaniKaniWebClient from "../../src/modules/WaniKaniWebClient";
import { registerPendingProgressAccount } from "../../src/services/offlineStudyProgressService";
import { getUserData, validateApiToken } from "../../src/utils/api";
import { getCacheStatus } from "../../src/utils/cache";
import { useAuthStore, useSettingsStore } from "../../src/utils/store";
import { useSession } from "../../src/contexts/AuthContext";
import PrivacyPolicyModal from "../../src/components/PrivacyPolicyModal";

type LoginMethod = "email" | "token";

const EMAIL_PASSWORD_LOGIN_ENABLED = false;
const LOGIN_METHODS: LoginMethod[] = EMAIL_PASSWORD_LOGIN_ENABLED
  ? ["token", "email"]
  : ["token"];
const LOGIN_METHOD_LABELS: Record<LoginMethod, string> = {
  token: "API Token",
  email: "Email Login",
};

export default function Login() {
  const [loginMethod, setLoginMethod] = useState<LoginMethod>("token");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
  const [androidKeyboardHeight, setAndroidKeyboardHeight] = useState(0);
  const [androidFormLayoutHeight, setAndroidFormLayoutHeight] = useState(0);
  const { signIn } = useSession();
  const { setUserData, setNeedsPostLoginCaching } = useAuthStore();
  const appTextSizeScale = useSettingsStore((state) => state.appTextSizeScale);
  const safeAreaInsets = useSafeAreaInsets();

  // Refs for keyboard navigation
  const passwordInputRef = useRef<TextInputInstance>(null);
  const mountedRef = useRef(true);
  const androidBaselineFormHeightRef = useRef(0);

  // Animation values for smooth transitions
  const formContentOpacity = useRef(new Animated.Value(1)).current;

  // Screen dimensions for responsive design
  const {
    width: screenWidth,
    height: screenHeight,
    fontScale,
  } = useWindowDimensions();
  const safeWidth = Math.max(
    240,
    screenWidth - safeAreaInsets.left - safeAreaInsets.right,
  );
  const isTablet = safeWidth > 768;
  const isIOS = Platform.OS === "ios";
  const usesLargeText = appTextSizeScale > 1 || fontScale > 1;

  // Enable LayoutAnimation on Android
  useEffect(() => {
    if (
      Platform.OS === "android" &&
      UIManager.setLayoutAnimationEnabledExperimental
    ) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android") return;

    const handleKeyboardDidShow = (event: KeyboardEvent) => {
      const nextHeight = Math.max(
        0,
        Math.round(event.endCoordinates?.height ?? 0),
      );
      setAndroidKeyboardHeight(nextHeight);
    };

    const handleKeyboardDidHide = () => {
      setAndroidKeyboardHeight(0);
    };

    const showSubscription = Keyboard.addListener(
      "keyboardDidShow",
      handleKeyboardDidShow,
    );
    const hideSubscription = Keyboard.addListener(
      "keyboardDidHide",
      handleKeyboardDidHide,
    );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    if (androidKeyboardHeight > 0 || androidFormLayoutHeight <= 0) return;
    androidBaselineFormHeightRef.current = Math.max(
      androidBaselineFormHeightRef.current,
      androidFormLayoutHeight,
    );
  }, [androidKeyboardHeight, androidFormLayoutHeight]);

  const handleFormContainerLayout = (event: LayoutChangeEvent) => {
    if (Platform.OS !== "android") return;
    const nextHeight = Math.round(event.nativeEvent.layout.height);
    setAndroidFormLayoutHeight((currentHeight) =>
      currentHeight === nextHeight ? currentHeight : nextHeight,
    );
  };

  const syncAndroidKeyboardMetrics = () => {
    if (Platform.OS !== "android") return;

    const syncMetrics = () => {
      if (!mountedRef.current) return;
      const keyboardMetrics = Keyboard.metrics();
      const measuredHeight = Math.max(
        0,
        Math.round(keyboardMetrics?.height ?? 0),
      );
      if (measuredHeight > 0) {
        setAndroidKeyboardHeight(measuredHeight);
      }
    };

    requestAnimationFrame(syncMetrics);
    setTimeout(syncMetrics, 120);
  };

  const androidAppliedKeyboardResize =
    Platform.OS === "android" &&
    androidKeyboardHeight > 0 &&
    androidBaselineFormHeightRef.current > 0
      ? Math.max(
          0,
          androidBaselineFormHeightRef.current - androidFormLayoutHeight,
        )
      : 0;
  const androidKeyboardFallbackLift =
    Platform.OS === "android" && androidKeyboardHeight > 0
      ? Math.max(0, androidKeyboardHeight - androidAppliedKeyboardResize)
      : 0;
  const androidKeyboardLift = Math.min(
    androidKeyboardFallbackLift,
    Math.round(screenHeight * 0.6),
  );

  // Handle tab change with smooth animation
  const handleTabChange = (index: number) => {
    const method = LOGIN_METHODS[index] ?? "token";

    // First, fade out form content only
    Animated.timing(formContentOpacity, {
      toValue: 0,
      duration: 150,
      useNativeDriver: true,
    }).start(() => {
      // Configure smooth layout animation for card height change
      LayoutAnimation.configureNext({
        duration: 300,
        update: {
          type: LayoutAnimation.Types.easeInEaseOut,
        },
      });

      // Change content (this will trigger the height animation)
      setLoginMethod(method);
      setSelectedIndex(index);

      // Then fade in form content
      Animated.timing(formContentOpacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }).start();
    });
  };

  const handleEmailLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert("Error", "Please enter both email and password");
      return;
    }

    setIsLoading(true);
    try {
      const loginResult = await WaniKaniWebClient.login(email, password);

      const isValid = await validateApiToken(loginResult.apiToken);
      if (isValid) {
        const userData = await getUserData(loginResult.apiToken, {
          forceRefresh: true,
        });
        await registerPendingProgressAccount(
          loginResult.apiToken,
          userData.data.id,
        );

        // Use the new signIn method from AuthContext
        await signIn(loginResult.apiToken);
        setUserData(userData.data);

        // Prepopulate Gravatar email if logging in with email
        useSettingsStore.getState().setGravatarEmail(email);

        const cacheStatus = await getCacheStatus();
        if (!cacheStatus.hasFreshCache && !cacheStatus.hasStaleCache) {
          setNeedsPostLoginCaching(true);
        }

        // Navigation is handled by AuthContext
      } else {
        Alert.alert(
          "Error",
          "Login succeeded but API token is invalid. Please try again.",
        );
      }
    } catch (error: any) {
      let errorMessage = "Failed to authenticate. Please try again later.";

      if (error.code === "WANIKANI_ERROR") {
        switch (error.message) {
          case "CSRF token not found":
            errorMessage = "Authentication failed. Please try again.";
            break;
          case "Incorrect email or password":
            errorMessage =
              "Incorrect email or password. Please check your credentials.";
            break;
          case "Account is in hibernation mode":
            errorMessage =
              "Your account is in hibernation mode. Please reactivate it on the WaniKani website.";
            break;
          case "API token not found":
            errorMessage =
              "Login failed. Please check your email and password.";
            break;
          default:
            errorMessage = error.message || errorMessage;
        }
      }

      Alert.alert("Error", errorMessage);
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTokenLogin = async () => {
    if (!apiToken.trim()) {
      Alert.alert("Error", "Please enter your API token");
      return;
    }

    setIsLoading(true);
    try {
      const isValid = await validateApiToken(apiToken);
      if (isValid) {
        const userData = await getUserData(apiToken, { forceRefresh: true });
        await registerPendingProgressAccount(apiToken, userData.data.id);

        // Use the new signIn method from AuthContext
        await signIn(apiToken);
        setUserData(userData.data);

        const cacheStatus = await getCacheStatus();
        if (!cacheStatus.hasFreshCache && !cacheStatus.hasStaleCache) {
          setNeedsPostLoginCaching(true);
        }

        // Navigation is handled by AuthContext
      } else {
        Alert.alert("Error", "Invalid API token. Please check and try again.");
      }
    } catch (error) {
      Alert.alert("Error", "Failed to authenticate. Please try again later.");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = () => {
    if (loginMethod === "email") {
      handleEmailLogin();
    } else {
      handleTokenLogin();
    }
  };

  const openWaniKaniWebsite = () => {
    if (loginMethod === "token") {
      Linking.openURL(
        "https://www.wanikani.com/settings/personal_access_tokens",
      );
    } else {
      Linking.openURL("https://www.wanikani.com/login");
    }
  };

  return (
    <LinearGradient
      colors={["#667eea", "#764ba2", "#f093fb"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.fullScreenGradient}
    >
      <View style={styles.container}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            usesLargeText && styles.scrollContentLargeText,
            {
              paddingTop: Math.max(safeAreaInsets.top, 20),
              paddingBottom: Math.max(safeAreaInsets.bottom, 20),
              paddingLeft: 20 + safeAreaInsets.left,
              paddingRight: 20 + safeAreaInsets.right,
            },
          ]}
          contentInsetAdjustmentBehavior="never"
          keyboardDismissMode={isIOS ? "interactive" : "on-drag"}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={usesLargeText}
        >
          <StatusBar style="light" />

          <View style={styles.headerContainer}>
            <Image
              source={require("../../assets/images/login.png")}
              style={[
                styles.loginImage,
                {
                  width: isTablet ? safeWidth * 0.6 : safeWidth * 0.8,
                  height: isTablet ? 160 : 120,
                },
              ]}
              resizeMode="contain"
            />
            <Text style={styles.title}>Kakehashi</Text>
            {/* <Text style={styles.subtitle}>Learn Japanese with Kakehashi</Text> */}
          </View>

          <KeyboardAvoidingView
            style={[
              styles.formContainer,
              Platform.OS === "android" &&
                androidKeyboardLift > 0 && {
                  paddingBottom: androidKeyboardLift,
                },
            ]}
            behavior={isIOS ? "padding" : "height"}
            keyboardVerticalOffset={isIOS ? 60 : 0}
            onLayout={handleFormContainerLayout}
          >
            <View style={styles.card}>
              {LOGIN_METHODS.length > 1 && (
                <SegmentedControl
                  values={LOGIN_METHODS.map(
                    (method) => LOGIN_METHOD_LABELS[method],
                  )}
                  selectedIndex={selectedIndex}
                  onChange={(event) => {
                    handleTabChange(event.nativeEvent.selectedSegmentIndex);
                  }}
                  style={styles.segmentedControl}
                  tintColor="#00A3FF"
                  backgroundColor="#f5f5f5"
                  fontStyle={{ color: "#666", fontSize: 16 }}
                  activeFontStyle={{
                    color: "white",
                    fontSize: 16,
                    fontWeight: "600",
                  }}
                />
              )}

              <Animated.View
                style={[
                  styles.formContent,
                  {
                    opacity: formContentOpacity,
                  },
                ]}
              >
                {loginMethod === "email" ? (
                  <>
                    <Text style={styles.label}>Email</Text>
                    <TextInput
                      style={styles.input}
                      defaultValue={email}
                      onChangeText={setEmail}
                      onFocus={syncAndroidKeyboardMetrics}
                      placeholder="Enter your email"
                      placeholderTextColor="#999"
                      autoCapitalize="none"
                      keyboardType="email-address"
                      autoCorrect={false}
                      autoComplete="email"
                      textContentType="emailAddress"
                      returnKeyType="next"
                      onSubmitEditing={() => passwordInputRef.current?.focus()}
                    />

                    <Text style={styles.label}>Password</Text>
                    <View style={styles.passwordContainer}>
                      <TextInput
                        ref={passwordInputRef}
                        style={styles.passwordInput}
                        defaultValue={password}
                        onChangeText={setPassword}
                        onFocus={syncAndroidKeyboardMetrics}
                        placeholder="Enter your password"
                        placeholderTextColor="#999"
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="password"
                        textContentType="password"
                        returnKeyType="go"
                        onSubmitEditing={handleLogin}
                      />
                      <TouchableOpacity
                        style={styles.passwordToggle}
                        onPress={() => setShowPassword(!showPassword)}
                      >
                        <Ionicons
                          name={showPassword ? "eye-off" : "eye"}
                          size={24}
                          color="#666"
                        />
                      </TouchableOpacity>
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={styles.label}>API Token</Text>
                    <TextInput
                      style={styles.input}
                      accessibilityLabel="WaniKani API token"
                      defaultValue={apiToken}
                      onChangeText={setApiToken}
                      onFocus={syncAndroidKeyboardMetrics}
                      placeholder="Paste your API token here"
                      placeholderTextColor="#999"
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="password"
                      textContentType="password"
                    />
                  </>
                )}

                <TouchableOpacity
                  style={[styles.button, isLoading && styles.buttonDisabled]}
                  accessibilityRole="button"
                  accessibilityLabel="Login"
                  accessibilityState={{ disabled: isLoading, busy: isLoading }}
                  onPress={handleLogin}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <ActivityIndicator color="white" />
                  ) : (
                    <Text style={styles.buttonText}>Login</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={openWaniKaniWebsite}
                  style={styles.link}
                >
                  <Text style={styles.linkText}>
                    {loginMethod === "token"
                      ? "Get your API token from WaniKani settings"
                      : "Or get your API token from WaniKani settings"}
                  </Text>
                </TouchableOpacity>
              </Animated.View>
            </View>

            <TouchableOpacity
              onPress={() => setShowPrivacyPolicy(true)}
              style={styles.privacyLink}
            >
              <Text style={styles.privacyLinkText}>Privacy Policy</Text>
            </TouchableOpacity>
          </KeyboardAvoidingView>
        </ScrollView>
      </View>

      <PrivacyPolicyModal
        visible={showPrivacyPolicy}
        onClose={() => setShowPrivacyPolicy(false)}
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    justifyContent: "center",
  },
  scrollContentLargeText: {
    justifyContent: "flex-start",
  },
  headerContainer: {
    alignItems: "center",
    marginBottom: 40,
  },
  loginImage: {
    marginBottom: 20,
  },
  title: {
    fontSize: 42,
    fontWeight: "bold",
    color: "white",
    maxWidth: "100%",
    textAlign: "center",
    textShadowColor: "rgba(0, 0, 0, 0.3)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  subtitle: {
    fontSize: 18,
    marginTop: 8,
    color: "rgba(255, 255, 255, 0.9)",
    textAlign: "center",
  },
  formContainer: {
    width: "100%",
  },
  fullScreenGradient: {
    flex: 1,
  },
  card: {
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    borderRadius: 20,
    padding: 24,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  segmentedControl: {
    marginBottom: 24,
    minHeight: 44,
  },
  formContent: {
    // This container will have animated opacity
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
    color: "#333",
  },
  input: {
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    borderWidth: 1,
    borderColor: "#ddd",
    marginBottom: 20,
    backgroundColor: "white",
    color: "#333",
  },
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },
  passwordInput: {
    flex: 1,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    borderWidth: 1,
    borderColor: "#ddd",
    paddingRight: 50,
    backgroundColor: "white",
    color: "#333",
  },
  passwordToggle: {
    position: "absolute",
    right: 15,
    padding: 5,
  },
  button: {
    backgroundColor: "#00A3FF",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    marginTop: 10,
    minHeight: 54,
    justifyContent: "center",
    shadowColor: "#00A3FF",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  buttonDisabled: {
    backgroundColor: "#87CEEB",
    shadowOpacity: 0.1,
  },
  buttonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
  },
  link: {
    marginTop: 20,
    alignItems: "center",
  },
  linkText: {
    fontSize: 14,
    color: "#00A3FF",
    textAlign: "center",
  },
  privacyLink: {
    marginTop: 20,
    alignItems: "center",
  },
  privacyLinkText: {
    fontSize: 14,
    color: "rgba(255, 255, 255, 0.8)",
    textAlign: "center",
    textDecorationLine: "underline",
  },
});
