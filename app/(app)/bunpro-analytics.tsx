import { Redirect, Stack } from "expo-router";
import { View } from "react-native";
import BunproAnalytics from "../../src/components/bunpro/BunproAnalytics";
import { isPortegoUsername } from "../../src/utils/portegoAccess";
import { useOptionalSafeAreaInsets } from "../../src/utils/safe-area";
import { useAuthStore } from "../../src/utils/store";
import { useTheme } from "../../src/utils/theme";

export default function BunproAnalyticsRoute() {
  const username = useAuthStore((state) => state.userData?.username);
  const { theme } = useTheme();
  const insets = useOptionalSafeAreaInsets();
  if (!isPortegoUsername(username)) return <Redirect href="/(app)/(tabs)" />;
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.backgroundColor,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <Stack.Screen
        options={{
          title: "Bunpro analytics",
          headerShown: true,
          headerBackButtonDisplayMode: "minimal",
          headerStyle: { backgroundColor: theme.backgroundColor },
          headerTintColor: theme.textColor,
        }}
      />
      <BunproAnalytics />
    </View>
  );
}
