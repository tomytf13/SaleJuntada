import { FootballCrests } from "./FootballCrests";
import { gatheringLocation } from "../utils/gatheringLocation";
import {
  ArrowUpRight,
  CalendarDays,
  Clock3,
  MapPin,
  Navigation,
  Share2,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useInvitationMusic } from "../hooks/useInvitationMusic";
import "./Invitation.css";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { calendarDate, clockTime } from "../utils/schedule";
import type { Gathering } from "../services/gatheringService";

export function GatheringHero({
  gathering,
  onShare,
  playMusic = false,
  answer,
}: {
  gathering: Gathering;
  onShare(): void;
  /** La música suena sólo en la invitación, no en la app de quien ya se sumó. */
  playMusic?: boolean;
  /** Aceptar o avisar que no va: en la invitación van justo debajo del video. */
  answer?: ReactNode;
}) {
  const musicId = playMusic && gathering.status !== "CLOSED" && gathering.status !== "CANCELLED"
    ? gathering.musicVideoId ?? null
    : null;
  const { attachPlayer, ...music } = useInvitationMusic(musicId);
  const { directionsUrl } = gatheringLocation(gathering);
  const startsAt = gathering.finalizedStart
    ? new Date(gathering.finalizedStart)
    : null;
  const date = startsAt
    ? new Intl.DateTimeFormat("es-AR", {
        timeZone: gathering.timeZone,
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(startsAt)
    : gathering.status === "CLOSED" ? "Sin fecha confirmada" : "Buscando fecha";
  const time = startsAt
    ? new Intl.DateTimeFormat("es-AR", {
        timeZone: gathering.timeZone,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(startsAt)
    : null;
  const count = gathering.participantCount ?? gathering.participants.length;
  const dateContent = (
    <>
      <span className="invite-detail-icon">
        <CalendarDays size={21} aria-hidden="true" />
      </span>
      <span className="invite-detail-copy">
        <small>CUÁNDO</small>
        <strong>{date}</strong>
        {time ? (
          <span className="invite-time">
            <Clock3 size={14} aria-hidden="true" />
            {time}
            {gathering.finalizedEnd
              ? ` – ${clockTime(gathering.finalizedEnd, gathering.timeZone)}${calendarDate(gathering.finalizedEnd, gathering.timeZone) !== calendarDate(gathering.finalizedStart!, gathering.timeZone) ? " (día siguiente)" : ""}`
              : ""}{" "}
            h
          </span>
        ) : (
          gathering.status !== "CLOSED" && <span>El horario se define entre todos</span>
        )}
      </span>
      {gathering.isParticipant ? (
        <ArrowUpRight
          className="invite-date-arrow"
          size={18}
          aria-hidden="true"
        />
      ) : null}
    </>
  );

  return (
    <section
      className="gathering-hero invitation-card"
      id="inicio"
      aria-labelledby="gathering-title"
    >
      <div className="invite-main">
        <div className="invite-intro">
          <span className="invite-eyebrow">
            <span aria-hidden="true" />
            {gathering.status === "CLOSED" ? "JUNTADA CERRADA" : gathering.status === "CANCELLED"
              ? "JUNTADA CANCELADA"
              : gathering.isParticipant
                ? "TU JUNTADA"
                : "TENÉS UNA INVITACIÓN"}
          </span>
          <div className="invite-art" aria-hidden="true">
            <span className="invite-art-orbit" />
            <Sparkles size={42} strokeWidth={1.25} />
            <span className="invite-art-dot" />
          </div>
          <FootballCrests title={gathering.title} />
          <div className="invite-title-row">
            <h1 id="gathering-title">{gathering.title}</h1>
            {musicId && music.ready && !music.failed ? (
              <button type="button" className="invite-mute" data-music-toggle onClick={music.toggle} aria-label={music.muted ? "Activar el sonido" : "Silenciar la música"}>
                {music.muted ? <VolumeX size={22} aria-hidden="true" /> : <Volume2 size={22} aria-hidden="true" />}
              </button>
            ) : null}
          </div>
          {gathering.coverImage ? <img className="invite-cover" src={gathering.coverImage} alt="" /> : null}
          {musicId ? (
            <div className="invite-music">
              <div className="invite-music-player" ref={attachPlayer} />
              {music.failed ? <p>No pudimos cargar el video. <a href={`https://www.youtube.com/watch?v=${musicId}`} target="_blank" rel="noopener noreferrer">Escuchalo en YouTube</a>.</p> : null}
            </div>
          ) : null}
          {answer ? <div className="invite-answer-slot">{answer}</div> : null}
        </div>
        <div className="invite-details">
          {gathering.isParticipant ? (
            <Link
              className="invite-detail invite-date"
              to={`/j/${gathering.slug}/fecha`}
            >
              {dateContent}
            </Link>
          ) : (
            <div className="invite-detail invite-date">{dateContent}</div>
          )}
          <div className="invite-detail invite-place">
            <span className="invite-detail-icon">
              <MapPin size={21} aria-hidden="true" />
            </span>
            <div className="invite-detail-copy">
              <small>DÓNDE</small>
              <strong>
                {gathering.finalizedLocation ??
                  gathering.locationHint ??
                  "Lugar a definir"}
              </strong>
              {directionsUrl ? <a className="invite-directions" href={directionsUrl} target="_blank" rel="noreferrer"><Navigation size={16} aria-hidden="true" />Cómo llegar<ArrowUpRight size={15} aria-hidden="true" /></a> : null}
            </div>
          </div>
        </div>
      </div>
      <div className="invite-footer">
        <div className="invite-attendance">
          <span className="invite-people-icon" aria-hidden="true">
            <Users size={20} />
          </span>
          <span>
            <strong>
              {count}{" "}
              {count === 1 ? "persona ya se sumó" : "personas ya se sumaron"}
            </strong>
            <small>
              {gathering.status === "CLOSED" ? "Participaron en esta juntada" : gathering.isParticipant
                ? "Ya sos parte del plan"
                : "Sumate y organizate con el grupo"}
            </small>
          </span>
        </div>
        {gathering.status !== "CLOSED" && <button
          className="share-button invite-share"
          type="button"
          onClick={onShare}
        >
          <Share2 size={17} aria-hidden="true" />
          Compartir invitación
          <ArrowUpRight size={16} aria-hidden="true" />
        </button>}
      </div>
    </section>
  );
}
