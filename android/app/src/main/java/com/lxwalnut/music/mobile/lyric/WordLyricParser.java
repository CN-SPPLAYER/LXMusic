package com.lxwalnut.music.mobile.lyric;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class WordLyricParser {
  private static final Pattern LINE_PATTERN =
    Pattern.compile("^\\[(\\d{1,3}):(\\d{1,2})(?:\\.(\\d{1,3}))?\\](.*)$");
  private static final Pattern WORD_PATTERN = Pattern.compile("<(\\d+),(\\d+)>");

  private WordLyricParser() {}

  public static HashMap<Integer, ArrayList<WordInfo>> parse(String lxlyric) {
    HashMap<Integer, ArrayList<WordInfo>> result = new HashMap<>();
    if (lxlyric == null || lxlyric.length() == 0) return result;

    for (String raw : lxlyric.split("\\r\\n|\\n|\\r")) {
      String line = raw.trim();
      if (line.length() == 0) continue;
      Matcher lineMatcher = LINE_PATTERN.matcher(line);
      if (!lineMatcher.find()) continue;

      int lineTime = Integer.parseInt(lineMatcher.group(1)) * 60000
        + Integer.parseInt(lineMatcher.group(2)) * 1000
        + Integer.parseInt(lineMatcher.group(3) == null ? "0" : lineMatcher.group(3));
      String body = lineMatcher.group(4);

      ArrayList<Integer> starts = new ArrayList<>();
      ArrayList<Integer> ends = new ArrayList<>();
      ArrayList<Integer> offsets = new ArrayList<>();
      ArrayList<Integer> durations = new ArrayList<>();
      Matcher wordMatcher = WORD_PATTERN.matcher(body);
      while (wordMatcher.find()) {
        starts.add(wordMatcher.start());
        ends.add(wordMatcher.end());
        offsets.add(Integer.parseInt(wordMatcher.group(1)));
        durations.add(Integer.parseInt(wordMatcher.group(2)));
      }
      if (starts.isEmpty()) continue;

      ArrayList<WordInfo> words = new ArrayList<>(starts.size());
      for (int i = 0; i < starts.size(); i++) {
        int textStart = ends.get(i);
        int textEnd = i + 1 < starts.size() ? starts.get(i + 1) : body.length();
        if (textEnd < textStart) textEnd = textStart;
        String text = body.substring(textStart, textEnd);
        if (text.length() == 0) continue;
        words.add(new WordInfo(text, offsets.get(i), durations.get(i)));
      }
      if (!words.isEmpty()) result.put(lineTime, words);
    }
    return result;
  }

  public static ArrayList<WordInfo> fitToText(List<WordInfo> words, String text) {
    if (words == null || words.isEmpty() || text == null) return null;

    ArrayList<WordInfo> fitted = new ArrayList<>(words.size());
    for (WordInfo word : words) fitted.add(word.copy());

    for (WordInfo word : fitted) {
      if (word.text.length() == 0) continue;
      word.text = word.text.replaceFirst("^\\s+", "");
      break;
    }
    for (int i = fitted.size() - 1; i >= 0; i--) {
      WordInfo word = fitted.get(i);
      if (word.text.length() == 0) continue;
      word.text = word.text.replaceFirst("\\s+$", "");
      break;
    }

    StringBuilder builder = new StringBuilder(text.length());
    ArrayList<WordInfo> result = new ArrayList<>(fitted.size());
    for (WordInfo word : fitted) {
      if (word.text.length() == 0) continue;
      result.add(word);
      builder.append(word.text);
    }
    if (result.isEmpty()) return null;
    if (!builder.toString().trim().equals(text.trim())) return null;

    int lead = 0;
    while (lead < text.length() && Character.isWhitespace(text.charAt(lead))) lead++;
    int tail = text.length();
    while (tail > lead && Character.isWhitespace(text.charAt(tail - 1))) tail--;
    if (lead > 0) result.get(0).text = spaces(lead) + result.get(0).text;
    if (tail < text.length()) {
      WordInfo last = result.get(result.size() - 1);
      last.text += spaces(text.length() - tail);
    }
    return result;
  }

  private static String spaces(int count) {
    StringBuilder builder = new StringBuilder(count);
    for (int i = 0; i < count; i++) builder.append(' ');
    return builder.toString();
  }
}
