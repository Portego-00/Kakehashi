import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import BunproSearchScreen from "../../src/screens/BunproSearchScreen";
import SubjectSearchScreen from "../../src/screens/SubjectSearchScreen";
import { supportsNativeTabs } from "../../src/utils/nativeTabs";
import { useTheme } from "../../src/utils/theme";

export default function ReviewSearchScreen() {
  const router = useRouter();
  const { provider } = useLocalSearchParams<{ provider?: string }>();
  const isBunpro = provider === "bunpro";
  const { theme } = useTheme();
  const showNativeSearchBar = supportsNativeTabs();

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackButtonDisplayMode: "minimal",
          headerBackButtonMenuEnabled: false,
          // Reserve the header's space so it cannot cover the search controls.
          headerTransparent: false,
          headerStyle: { backgroundColor: theme.backgroundColor },
          headerShadowVisible: !showNativeSearchBar,
          // @ts-ignore iOS-only native search bar options
          headerSearchBarOptions: showNativeSearchBar
            ? {
                placement: "automatic",
                placeholder: isBunpro
                  ? "Search Bunpro grammar or vocabulary..."
                  : "Kanji, vocab, meanings, or radicals",
                autoFocus: true,
                hideNavigationBar: false,
                onChangeText: (
                  event: { nativeEvent?: { text?: string } } | undefined
                ) => {
                  const text = event?.nativeEvent?.text ?? "";
                  router.setParams({ query: text });
                },
                onCancelButtonPress: () => {
                  router.setParams({ query: "" });
                },
              }
            : undefined,
        }}
      />
      {isBunpro ? (
        <BunproSearchScreen inReview />
      ) : (
        <SubjectSearchScreen
          forceInlineSearchBar={!showNativeSearchBar}
          topPadding={12}
          showNativeTopTitle={false}
        />
      )}
    </>
  );
}
