// NeoPOS dönüş bağlantısı (https://api.obihub.app/neopos/donus?data=…): yanıtı bırakır, satış ekranına döner.
import React, { useEffect } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { setNeoposReturn } from "../../src/neopos-return";

export default function NeoposReturnScreen() {
  const { data } = useLocalSearchParams<{ data?: string }>();
  useEffect(() => {
    setNeoposReturn(String(data || ""));
    if (router.canGoBack()) router.back();
    else router.replace("/pos" as any);
  }, [data]);
  return <View />;
}
