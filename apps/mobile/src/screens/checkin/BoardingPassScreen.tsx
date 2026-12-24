import React, { useEffect, useMemo, useState } from "react";
import { Text } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { getBoardingPasses } from "../../api/endpoints";
import { BoardingPassCard } from "../../components/BoardingPassCard";
import { Card } from "../../components/Card";
import { ErrorNotice } from "../../components/ErrorNotice";
import { PipelineProgress } from "../../components/PipelineProgress";
import { Screen } from "../../components/Screen";

type Props = NativeStackScreenProps<any>;

export function BoardingPassScreen({ route }: Props) {
  const params = (route.params ?? {}) as Record<string, any>;
  const [status, setStatus] = useState("PENDING");
  const [passes, setPasses] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  const pnr = String(params.pnr ?? "");
  const sessionId = String(params.sessionId ?? "");

  useEffect(() => {
    let active = true;
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (attempts > 30) {
        clearInterval(timer);
        if (active) {
          setError({ message: "Your boarding pass is taking longer than usual." });
        }
        return;
      }
      void getBoardingPasses(pnr, sessionId)
        .then((result) => {
          if (!active) return;
          const nextStatus = String(result.status ?? "PENDING");
          setStatus(nextStatus);
          setPasses((result.boardingPasses as Array<Record<string, unknown>>) ?? []);
          if (nextStatus === "READY") {
            clearInterval(timer);
          }
        })
        .catch((e: { message: string; traceId?: string }) => {
          if (!active) return;
          setError({ message: e.message, traceId: e.traceId });
        });
    }, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pnr, sessionId]);

  const step = useMemo(() => {
    if (status === "READY") return 4;
    if (status === "PARTIAL" || status === "PENDING") return 3;
    if (status === "NOT_CHECKED_IN") return 1;
    return 2;
  }, [status]);

  return (
    <Screen>
      <Card>
        <Text>PNR {pnr}</Text>
        <PipelineProgress step={step} />
      </Card>
      {error ? <ErrorNotice message={error.message} traceId={error.traceId} /> : null}
      {passes.map((pass, index) => (
        <BoardingPassCard key={`${pass.passengerId ?? index}`} pass={pass} />
      ))}
    </Screen>
  );
}
