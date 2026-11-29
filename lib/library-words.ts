/**
 * The library's own words, in the reader's language.
 *
 * lib/library.ts stays the one source of the topics and tags themselves — their
 * keys, cloth colours, hints for the classifier — and this file only says what
 * each is called on screen. It is a lookup rather than a translated object so the
 * server-side classifier never sees a language, and so a topic with no line yet
 * falls back to its English name instead of a blank label.
 */

import type { Lang } from "./lang";
import { t, type StrKey } from "./strings";
import { isTopic, TOPIC, type Topic, type TopicKey } from "./library";

/**
 * Topic names, by key. Only the topics that genuinely read differently in
 * Vietnamese get a line; "AI", "Design" and "Product" are what a reader here
 * says too, so those keep the name the data gives them.
 */
const TOPIC_NAME: Partial<Record<TopicKey, StrKey>> = {
  science: "topicScience",
  health: "topicHealth",
  mind: "topicMind",
  philosophy: "topicPhilosophy",
  history: "topicHistory",
  politics: "topicSociety",
  learning: "topicLearning",
  living: "topicSpirit",
  scripture: "topicScripture",
  unsorted: "topicUnsorted",
};

/**
 * What a topic is called. Only the topics that genuinely read differently in
 * Vietnamese have their own line; the rest keep the name the data gives them,
 * because "AI", "Design" and "Product" are what a Vietnamese reader says too.
 */
export function topicName(topic: Topic, lang: Lang): string {
  const key = TOPIC_NAME[topic.key];
  return key ? t(lang, key) : topic.name;
}

/** Tag names, by key: the shelf's own filters. */
const TAG_NAME: Record<string, StrKey> = {
  reading: "tagReading",
  favorite: "tagFavourite",
  finished: "tagFinished",
  quick: "tagQuick",
  long: "tagLong",
  agent: "tagAgent",
};

export function tagName(key: string, lang: Lang): string {
  const line = TAG_NAME[key];
  return line ? t(lang, line) : key;
}

/**
 * The label under a run of books on the shelf: a topic, a month, or a length.
 * The keys come from lib/library.ts (`groupOf`), the words from here, so the
 * plank under the shelf is written in the same language as everything above it.
 */
export function runLabel(g: { key: string; icon?: string; month?: number }, lang: Lang): string {
  if (g.month !== undefined) {
    const at = new Date(Math.floor(g.month / 12), g.month % 12, 1);
    return at.toLocaleDateString(lang === "vi" ? "vi-VN" : "en-GB", { month: "long", year: "numeric" });
  }
  if (g.key === "sitting") return t(lang, "runSitting");
  if (g.key === "evening") return t(lang, "runEvening");
  if (g.key === "weekend") return t(lang, "runWeekend");
  if (isTopic(g.key)) return topicName(TOPIC[g.key], lang);
  if (g.key === "quick" || g.key === "long") return tagName(g.key, lang);
  return g.key;
}
