import { throwIfCancelled } from "../abort";
import { isValidSteamId64 } from "../../shared/steamId";
import type { ProfileSummary } from "../storage/accountsStore";
import type { SteamHttp } from "./httpClient";

const NO_PROFILE: ProfileSummary = { steamName: "", avatarUrl: "" };

const extractXmlValue = (xml: string, tagName: string): string => {
  const match = xml.match(new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`, "i"));
  return (match?.[1] ?? "").replace("<![CDATA[", "").replace("]]>", "").trim();
};

/** Profiles are cosmetic, so every failure except cancellation yields an empty summary. */
export const fetchProfile = async (http: SteamHttp, steamId: string, signal?: AbortSignal) => {
  if (!isValidSteamId64(steamId)) {
    return NO_PROFILE;
  }
  try {
    const url = `https://steamcommunity.com/profiles/${steamId}/?xml=1`;
    const { ok, body } = await http.getText(url, "application/xml,text/xml;q=0.9,*/*;q=0.8", signal);
    if (!ok) {
      return NO_PROFILE;
    }
    return { steamName: extractXmlValue(body, "steamID"), avatarUrl: extractXmlValue(body, "avatarFull") };
  } catch {
    throwIfCancelled(signal);
    return NO_PROFILE;
  }
};
