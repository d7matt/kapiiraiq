"use client";
import { useState } from "react";
import { db } from "@/lib/db";

export default function Alerts() {
  const [message, setMessage] = useState("");

  async function turnOn() {
    try {
      if (!("PushManager" in window)) {
        return setMessage("Not supported here. On iPhone, add the site to your Home Screen first.");
      }
      if ((await Notification.requestPermission()) !== "granted") {
        return setMessage("Notifications are blocked in your settings.");
      }
      await navigator.serviceWorker.register("/sw.js");
      const worker = await navigator.serviceWorker.ready;
      const options = { userVisibleOnly: true, applicationServerKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY };
      let sub = await worker.pushManager.getSubscription() ?? await worker.pushManager.subscribe(options);
      const save = () => {
        const json = sub.toJSON();
        return db.from("push_subscriptions").upsert(
          { endpoint: sub.endpoint, p256dh: json.keys!.p256dh, auth: json.keys!.auth },
          { onConflict: "endpoint" },
        );
      };
      let { error } = await save();
      if (error) {
        // This phone was registered to another account: start a fresh subscription.
        await sub.unsubscribe();
        sub = await worker.pushManager.subscribe(options);
        ({ error } = await save());
      }
      setMessage(error ? "Could not turn alerts on." : "Alerts are on for this phone.");
    } catch {
      setMessage("Could not turn alerts on.");
    }
  }

  return (
    <div>
      <button onClick={turnOn} className="w-full rounded-xl bg-emerald-600 py-2 text-sm font-semibold text-white">
        Turn on match alerts
      </button>
      {message && <p className="mt-1 text-sm">{message}</p>}
    </div>
  );
}
