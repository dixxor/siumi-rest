export type ReservationNotification = {
  reference: string;
  guestName: string;
  phone: string;
  email: string;
  roomName: string;
  guests: number;
  checkIn: string;
  checkOut: string;
  specialRequests: string;
};
export type NotificationResult = { status: "accepted" | "failed" | "not_configured"; providerMessageId: string | null; errorCode: string | null };

function templateText(value: string) { return value.replace(/[\r\n\t]+/g, " ").slice(0, 900); }

export async function sendAdminWhatsAppNotification(details: ReservationNotification): Promise<NotificationResult> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const recipient = (process.env.WHATSAPP_TO ?? "+94783914902").replace(/\D/g, "");
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME;
  const language = process.env.WHATSAPP_TEMPLATE_LANGUAGE ?? "en";
  const version = process.env.WHATSAPP_GRAPH_VERSION ?? "v27.0";
  if (!token || !phoneNumberId || !recipient || !templateName) return { status: "not_configured", providerMessageId: null, errorCode: null };

  const parameters = [
    details.reference,
    details.guestName,
    details.phone,
    details.email,
    details.roomName,
    String(details.guests),
    details.checkIn,
    details.checkOut,
    details.specialRequests || "None",
  ].map((text) => ({ type: "text", text: templateText(text) }));

  try {
    const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "template",
        template: { name: templateName, language: { code: language }, components: [{ type: "body", parameters }] },
      }),
    });
    const result = await response.json() as { messages?: Array<{ id?: string }>; error?: { code?: number } };
    if (!response.ok) return { status: "failed", providerMessageId: null, errorCode: String(result.error?.code ?? response.status) };
    return { status: "accepted", providerMessageId: result.messages?.[0]?.id ?? null, errorCode: null };
  } catch (error) {
    return { status: "failed", providerMessageId: null, errorCode: error instanceof Error ? error.name : "unknown" };
  }
}
