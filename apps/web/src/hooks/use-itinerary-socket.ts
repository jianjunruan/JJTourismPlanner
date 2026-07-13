"use client";

import { useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";
import { API_URL } from "@/lib/api-client";
import type { ItineraryItem } from "@/types/api";

interface Handlers {
  onCreated?: (item: ItineraryItem) => void;
  onUpdated?: (item: ItineraryItem) => void;
  onDeleted?: (payload: { id: string }) => void;
  onReordered?: (moves: { itemId: string; dayId: string; sortOrder: number }[]) => void;
}

// Live multi-editor sync for the itinerary builder, matching the gateway
// contract in apps/api/src/modules/itinerary/itinerary.gateway.ts.
export function useItinerarySocket(tripId: string, accessToken: string | null, handlers: Handlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!accessToken) return;
    const origin = API_URL.replace(/\/v1$/, "");
    const socket: Socket = io(`${origin}/v1/ws/trips`, {
      auth: { token: accessToken },
      transports: ["websocket"],
    });

    socket.on("connect", () => socket.emit("trip:join", { tripId }));
    socket.on("item:created", (item: ItineraryItem) => handlersRef.current.onCreated?.(item));
    socket.on("item:updated", (item: ItineraryItem) => handlersRef.current.onUpdated?.(item));
    socket.on("item:deleted", (payload: { id: string }) => handlersRef.current.onDeleted?.(payload));
    socket.on("item:reordered", (moves: { itemId: string; dayId: string; sortOrder: number }[]) =>
      handlersRef.current.onReordered?.(moves),
    );

    return () => {
      socket.emit("trip:leave", { tripId });
      socket.disconnect();
    };
  }, [tripId, accessToken]);
}
