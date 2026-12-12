package com.lxwalnut.music.mobile.lyric;

import java.util.List;

public final class WordKaraoke {
  private WordKaraoke() {}

  public static float charProgressAt(List<WordInfo> words, int elapsedMs) {
    if (words == null || words.isEmpty()) return 0f;
    float index = 0f;
    for (WordInfo word : words) {
      if (elapsedMs < word.start) return index;
      int length = word.text.length();
      if (word.dur <= 0 || elapsedMs >= word.start + word.dur) {
        index += length;
        continue;
      }
      float fraction = (elapsedMs - word.start) / (float) word.dur;
      if (fraction < 0f) fraction = 0f;
      if (fraction > 1f) fraction = 1f;
      return index + fraction * length;
    }
    return index;
  }

  public static int wordsEnd(List<WordInfo> words) {
    int end = 0;
    if (words != null) {
      for (WordInfo word : words) {
        if (word.end() > end) end = word.end();
      }
    }
    return end;
  }

  public static int totalChars(List<WordInfo> words) {
    int total = 0;
    if (words != null) {
      for (WordInfo word : words) total += word.text.length();
    }
    return total;
  }
}
