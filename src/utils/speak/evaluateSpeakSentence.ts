import { WORD_RECORDING_SHORT_PASS_MAX_LENGTH } from '@src/constants/study/word-practice/wordRecordingExceptions'
import {
  getTextSimilarity,
  normalizeSpeechText,
} from '@utils/speechTextSimilarity'

const WORD_MATCH_THRESHOLD = 0.2
const SENTENCE_PASS_THRESHOLD = 0.5

function isShortPassWord(word: string) {
  return word.length > 0 && word.length <= WORD_RECORDING_SHORT_PASS_MAX_LENGTH
}

type WordAlignment = {
  matchedCount: number
  exactCount: number
  firstMatch: { targetIndex: number; rest: WordAlignment } | null
}

function preferAlignment(first: WordAlignment, second: WordAlignment) {
  if (first.matchedCount !== second.matchedCount) {
    return first.matchedCount > second.matchedCount ? first : second
  }
  return first.exactCount >= second.exactCount ? first : second
}

function getSpeechWords(text: string): string[] {
  return normalizeSpeechText(text).split(' ').filter(Boolean)
}

export function evaluateSpeakSentence(
  transcript: string,
  sentence: string,
  silent = false,
) {
  const targetWords = getSpeechWords(sentence)
  if (silent) return { matchedWordIndexes: [], isCorrect: false }
  const spokenWords = getSpeechWords(transcript)
  const empty: WordAlignment = {
    matchedCount: 0,
    exactCount: 0,
    firstMatch: null,
  }
  let nextRow = Array<WordAlignment>(spokenWords.length + 1).fill(empty)

  for (
    let targetIndex = targetWords.length - 1;
    targetIndex >= 0;
    targetIndex -= 1
  ) {
    const targetWord = targetWords[targetIndex]
    if (isShortPassWord(targetWord)) continue
    const row = nextRow.slice()
    for (
      let spokenIndex = spokenWords.length - 1;
      spokenIndex >= 0;
      spokenIndex -= 1
    ) {
      const spokenWord = spokenWords[spokenIndex]
      const skip = preferAlignment(row[spokenIndex + 1], nextRow[spokenIndex])
      if (getTextSimilarity(spokenWord, targetWord) < WORD_MATCH_THRESHOLD) {
        row[spokenIndex] = skip
        continue
      }
      const rest = nextRow[spokenIndex + 1]
      const match: WordAlignment = {
        matchedCount: rest.matchedCount + 1,
        exactCount: rest.exactCount + Number(spokenWord === targetWord),
        firstMatch: { targetIndex, rest },
      }
      row[spokenIndex] = preferAlignment(match, skip)
    }
    nextRow = row
  }

  const matchedWordIndexes: number[] = []
  let alignment = nextRow[0]
  while (alignment.firstMatch) {
    matchedWordIndexes.push(alignment.firstMatch.targetIndex)
    alignment = alignment.firstMatch.rest
  }
  targetWords.forEach((word, index) => {
    if (isShortPassWord(word)) matchedWordIndexes.push(index)
  })
  matchedWordIndexes.sort((left, right) => left - right)
  const isCorrect =
    targetWords.length > 0 &&
    matchedWordIndexes.length / targetWords.length >= SENTENCE_PASS_THRESHOLD
  return { matchedWordIndexes, isCorrect }
}
