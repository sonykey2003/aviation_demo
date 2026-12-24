import React, { useEffect, useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";

import { chat } from "../../api/endpoints";
import { brand } from "../../brand";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ErrorNotice } from "../../components/ErrorNotice";
import { Screen } from "../../components/Screen";
import { randomHex } from "../../telemetry/traceparent";
import { useAuth } from "../../state/AuthContext";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

export function AssistantScreen() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("Is SX318 on time today?");
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState("as_boot");
  const sessionIdRef = useRef<string>("as_boot");
  const auth = useAuth();

  useEffect(() => {
    void randomHex(4).then((hex) => {
      const next = `as_${hex}`;
      sessionIdRef.current = next;
      setSessionId(next);
    });
  }, []);

  async function send() {
    if (!input.trim()) return;
    const userMessage = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: userMessage }]);
    setLoading(true);
    setError(null);
    try {
      const result = await chat({
        sessionId: sessionIdRef.current,
        message: userMessage,
        memberId: auth.member?.memberId ?? null,
        channel: "mobile",
        locale: "en-SG",
      });
      setMessages((prev) => [...prev, { role: "assistant", text: String(result.reply ?? "") }]);
    } catch (e) {
      setError({ message: (e as Error).message, traceId: (e as { traceId?: string }).traceId });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Card>
        <Text style={{ fontWeight: "700" }}>{brand.assistantName}</Text>
        <Text>Session: {sessionId}</Text>
        <TextInput value={input} onChangeText={setInput} placeholder="Ask Straits..." />
        <Button title={loading ? "Sending..." : "Send"} onPress={() => void send()} disabled={loading} />
        {error ? <ErrorNotice message={error.message} traceId={error.traceId} /> : null}
      </Card>
      <View style={{ gap: 8 }}>
        {messages.map((message, index) => (
          <Card key={`${message.role}-${index}`}>
            <Text style={{ fontWeight: "700" }}>{message.role === "user" ? "You" : brand.assistantName}</Text>
            <Text>{message.text}</Text>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
