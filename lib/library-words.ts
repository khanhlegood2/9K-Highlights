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
import type { Topic, TopicKey } from "./library";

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
