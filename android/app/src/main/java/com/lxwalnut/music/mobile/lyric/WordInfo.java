package com.lxwalnut.music.mobile.lyric;

public class WordInfo {
  public String text;

  public int start;

  public int dur;

  public WordInfo(String text, int start, int dur) {
    this.text = text;
    this.start = start;
    this.dur = dur;
  }

  public WordInfo copy() {
    return new WordInfo(text, start, dur);
  }

  public int end() {
    return start + dur;
  }
}
