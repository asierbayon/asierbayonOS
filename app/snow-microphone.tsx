"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createBlowDetector } from "./blow-detector";

export type SnowMicrophone = ReturnType<typeof useSnowMicrophone>;

type Session = {
  context: AudioContext;
  stream?: MediaStream;
  startupTimer?: number;
  readBlow?: () => number;
};

export function useSnowMicrophone() {
  const session = useRef<Session | null>(null);
  const indicator = useRef<HTMLElement>(null);
  const [state, setState] = useState<"off" | "pending" | "on">("off");
  const [error, setError] = useState("");

  const stop = useCallback(() => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    window.clearTimeout(current.startupTimer);
    current.stream?.getTracks().forEach((track) => track.stop());
    void current.context.close();
    setState("off");
  }, []);

  useEffect(() => {
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [stop]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(""), 5000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const volume = useCallback(() => {
    const level = session.current?.readBlow?.() ?? 0;
    if (indicator.current) indicator.current.style.transform = `scale(${1 + level * 0.65})`;
    return level;
  }, []);

  async function requestMicrophone(current: Session) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { noiseSuppression: false, autoGainControl: false, echoCancellation: false },
    });
    // Permission can arrive after cancellation or a failed audio startup.
    if (session.current !== current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    current.stream = stream;
    stream.getAudioTracks()[0].addEventListener("ended", stop, { once: true });
    // Don't hold an open mic indefinitely if Web Audio stays suspended.
    current.startupTimer = window.setTimeout(() => {
      stop();
      setError("Audio didn’t start. Tap Blow snow to try again.");
    }, 5000);
  }

  async function start() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      setError(window.isSecureContext
        ? "Microphone unavailable here. Open this page directly in your browser and try again."
        : "Open this page over HTTPS to use the microphone.");
      return;
    }
    let current: Session | null = null;
    try {
      const context = new AudioContext();
      current = { context };
      session.current = current;
      setState("pending");
      // Request permission during the tap, even if Web Audio is slow to resume.
      await Promise.all([requestMicrophone(current), context.resume()]);
      if (session.current !== current || !current.stream) return;
      window.clearTimeout(current.startupTimer);
      const analyser = context.createAnalyser();
      analyser.fftSize = context.sampleRate > 64000 ? 4096 : 2048;
      const samples = new Float32Array(analyser.fftSize);
      const detect = createBlowDetector(context.sampleRate, samples.length);
      context.createMediaStreamSource(current.stream).connect(analyser);
      current.readBlow = () => {
        analyser.getFloatTimeDomainData(samples);
        return detect(samples, context.currentTime);
      };
      setState("on");
    } catch (err) {
      if (session.current !== current) return;
      stop();
      setError(err instanceof DOMException && err.name === "NotAllowedError"
        ? "Allow the mic for this site in your browser. Check your browser’s mic permission in device settings too."
        : "Couldn’t start the microphone. Check your input device and try again.");
    }
  }

  return { state, error, indicator, volume, stop, toggle: state === "off" ? start : stop };
}

export function WindIcon({ size = 16 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M3 8h8a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M5 16h9a3 3 0 1 1-3 3" />
    </svg>
  );
}

export default function SnowMicButton({ mic }: { mic: SnowMicrophone }) {
  const { state, error, indicator, toggle } = mic;
  const active = state === "on";
  return (
    <div className="snow-control" data-state={state}>
      <button
        type="button"
        title={active ? "Blow into your microphone to move the snow. Click to stop." :
          state === "pending" ? "Cancel microphone request" : "Blow snow with your microphone"}
        onClick={toggle}
      >
        {active ? <i ref={indicator} aria-hidden="true" /> : <WindIcon />}
        {active ? "Stop mic" : state === "pending" ? "Cancel" : "Blow snow"}
      </button>
      {error && <div role="status" className="menu-notice">{error}</div>}
    </div>
  );
}
