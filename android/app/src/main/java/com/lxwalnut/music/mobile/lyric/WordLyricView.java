package com.lxwalnut.music.mobile.lyric;

import java.util.List;

public interface WordLyricView {
  void setPlayTimeProvider(PlayTimeProvider provider);

  void setWordMode(boolean enabled);

  void setWordColors(int unplayColor, int playedColor);

  void setWords(List<WordInfo> words, int lineStartMs);

  void setBlockEnd(int blockEnd);

  void setLineEnd(int lineEndMs);
}
