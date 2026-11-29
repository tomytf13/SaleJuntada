import { request } from "./gatheringService";

export type Personalization = { coverImage: string | null; musicVideoId: string | null };

const decline = (slug: string) => `/gatherings/${encodeURIComponent(slug)}/decline`;

export const invitationService = {
  personalize(gatheringId: string, participantId: string, token: string, input: { coverImage?: string; musicUrl?: string }) {
    return request<Personalization>(`/gatherings/${gatheringId}/participants/${participantId}/personalization`, {
      method: "PUT",
      headers: { "x-participant-token": token },
      body: JSON.stringify(input),
    });
  },
  declineStatus(slug: string) {
    return request<{ declined: boolean }>(decline(slug));
  },
  decline(slug: string, name: string) {
    return request<{ declined: boolean }>(decline(slug), { method: "POST", body: JSON.stringify({ name }) });
  },
  withdrawDecline(slug: string) {
    return request<{ declined: boolean }>(decline(slug), { method: "DELETE" });
  },
};
