import { useColors } from "@/contexts/theme";
import { layout } from "@/constants/layout";
import React from "react";
import { StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from "react-native";

export interface LabeledInputProps extends TextInputProps {
  label: string;
  /** Layout for the label + field wrapper (e.g. `{ flex: 1 }` in a row). */
  containerStyle?: ViewStyle;
}

/**
 * A text field with a small label above it: a soft rounded field on the card
 * colour, outlined in white while focused. A `style` prop adds to the field's
 * look (e.g. a taller multiline box) instead of replacing it.
 *
 * @example <LabeledInput label="Name" value={name} onChangeText={setName} placeholder="Business name" />
 */
export function LabeledInput({ label, containerStyle, style, onFocus, onBlur, multiline, ...props }: LabeledInputProps) {
  const C = useColors();
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, { color: C.txt2 }]}>{label}</Text>
      <TextInput
        placeholderTextColor={C.txt3}
        multiline={multiline}
        {...props}
        style={[
          styles.field,
          multiline && styles.multiline,
          { backgroundColor: C.card, borderColor: focused ? C.accent : "transparent", color: C.txt },
          style,
        ]}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: layout.gap.md },
  label: { fontFamily: "Roobert-SemiBold", fontSize: 13, letterSpacing: -0.1, marginBottom: 7, marginLeft: 4 },
  field: {
    height: layout.inputHeight + 4,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: 16,
    fontFamily: "Roobert-Regular",
    fontSize: 15,
  },
  multiline: { height: 96, paddingTop: 14, paddingBottom: 14, textAlignVertical: "top" },
});
