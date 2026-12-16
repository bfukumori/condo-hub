import { sendNotification, setVapidDetails } from "web-push";
import { getWebPushEnv } from "@/env";

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface WebPushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export interface WebPushSendResult {
  configured: boolean;
  sent: number;
  expiredEndpoints: string[];
}

export interface WebPushSender {
  isConfigured(): boolean;
  getPublicKey(): string | null;
  sendToSubscriptions(params: {
    subscriptions: PushSubscriptionRecord[];
    payload: WebPushPayload;
  }): Promise<WebPushSendResult>;
}

interface WebPushErrorLike {
  statusCode?: number;
}

function getStatusCode(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    return (error as WebPushErrorLike).statusCode;
  }
  return undefined;
}

export function createWebPushSender(): WebPushSender {
  const env = getWebPushEnv();

  return {
    isConfigured() {
      return env !== null;
    },

    getPublicKey() {
      return env?.publicKey ?? null;
    },

    async sendToSubscriptions({ subscriptions, payload }) {
      if (!env || subscriptions.length === 0) {
        return {
          configured: env !== null,
          sent: 0,
          expiredEndpoints: [],
        };
      }

      setVapidDetails(env.subject, env.publicKey, env.privateKey);

      const serialized = JSON.stringify({
        ...payload,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
      });

      let sent = 0;
      const expiredEndpoints: string[] = [];

      await Promise.all(
        subscriptions.map(async (sub) => {
          try {
            await sendNotification(
              {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.p256dh,
                  auth: sub.auth,
                },
              },
              serialized,
            );
            sent += 1;
          } catch (error) {
            const status = getStatusCode(error);
            if (status === 404 || status === 410) {
              expiredEndpoints.push(sub.endpoint);
            }
          }
        }),
      );

      return {
        configured: true,
        sent,
        expiredEndpoints,
      };
    },
  };
}
