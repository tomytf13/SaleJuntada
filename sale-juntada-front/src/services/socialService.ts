import { request } from "./gatheringService";

export type SocialProfile = {
  instagramUsername: string | null;
  tiktokUsername: string | null;
  facebookUsername: string | null;
  whatsappPhone: string | null;
  showWhatsapp: boolean;
};

export type SocialProfileInput = {
  instagramUsername: string;
  tiktokUsername: string;
  facebookUsername: string;
  whatsappPhone: string;
  showWhatsapp: boolean;
};

const path = (gatheringId: string, participantId: string) =>
  `/gatherings/${gatheringId}/participants/${participantId}/social-links`;

export const socialService = {
  get(gatheringId: string, participantId: string, token: string) {
    return request<SocialProfile>(path(gatheringId, participantId), {
      headers: { "x-participant-token": token },
    });
  },
  save(gatheringId: string, participantId: string, token: string, input: SocialProfileInput) {
    return request<SocialProfile>(path(gatheringId, participantId), {
      method: "PUT",
      headers: { "x-participant-token": token },
      body: JSON.stringify(input),
    });
  },
};
