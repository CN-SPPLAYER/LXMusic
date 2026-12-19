package com.lxwalnut.music.mobile.wave;

import android.media.audiofx.Visualizer;
import android.util.Log;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import javax.annotation.Nonnull;

public class QueWaveModule extends ReactContextBaseJavaModule {
  private static final String TAG = "QueWaveModule";
  private static final String EVENT_NAME = "QueWaveSpectrum";
  private static final int FFT_SIZE = 1024;
  private static final double MIN_FREQ = 30.0;
  private static final double DB_FLOOR = -62.0;
  private static final double DB_RANGE = 56.0;
  private static final double ATTACK = 0.6;
  private static final double RELEASE = 0.3;

  private final ReactApplicationContext reactContext;
  private Visualizer visualizer;
  private int bandCount = 96;
  private double[] spectrumData = new double[96];
  private double[] rawBands = new double[48];
  private double[] window = new double[0];
  private double[] fftRe = new double[FFT_SIZE];
  private double[] fftIm = new double[FFT_SIZE];
  private double[] magnitudes = new double[FFT_SIZE / 2];
  private volatile boolean running = false;

  private final Visualizer.OnDataCaptureListener captureListener =
      new Visualizer.OnDataCaptureListener() {
        @Override
        public void onWaveFormDataCapture(Visualizer visualizer, byte[] waveform, int samplingRate) {
          if (!running) return;
          try {
            computeSpectrum(waveform, samplingRate);
            emitSpectrum();
          } catch (Throwable t) {
            Log.w(TAG, "waveform_capture_failed", t);
          }
        }

        @Override
        public void onFftDataCapture(Visualizer visualizer, byte[] fft, int samplingRate) {}
      };

  public QueWaveModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
  }

  @Nonnull
  @Override
  public String getName() {
    return "QueWaveModule";
  }

  private void releaseVisualizer() {
    running = false;
    Visualizer current = visualizer;
    visualizer = null;
    if (current != null) {
      try {
        current.setEnabled(false);
      } catch (Throwable ignored) {}
      try {
        current.setDataCaptureListener(null, Visualizer.getMaxCaptureRate(), false, false);
      } catch (Throwable ignored) {}
      try {
        current.release();
      } catch (Throwable ignored) {}
    }
  }

  @ReactMethod
  public void start(int sessionId, int bands, Promise promise) {
    releaseVisualizer();
    int nextBands = bands;
    if (nextBands < 4) nextBands = 4;
    if (nextBands % 2 != 0) nextBands += 1;
    bandCount = nextBands;
    spectrumData = new double[bandCount];
    rawBands = new double[bandCount / 2];
    try {
      Visualizer next = new Visualizer(sessionId);
      next.setEnabled(false);
      int[] range = Visualizer.getCaptureSizeRange();
      if (range != null && range.length >= 2) {
        int size = Math.max(range[0], Math.min(range[1], 1024));
        next.setCaptureSize(size);
      }
      int rate = Math.min(Visualizer.getMaxCaptureRate(), 20000);
      next.setDataCaptureListener(captureListener, rate, true, false);
      next.setEnabled(true);
      visualizer = next;
      running = true;
      promise.resolve(true);
    } catch (Throwable t) {
      Log.w(TAG, "start_failed", t);
      releaseVisualizer();
      promise.reject("que_wave_start_failed", t.getMessage() != null ? t.getMessage() : "start failed");
    }
  }

  @ReactMethod
  public void stop(Promise promise) {
    releaseVisualizer();
    promise.resolve(true);
  }

  private void emitSpectrum() {
    final double[] data = spectrumData.clone();
    reactContext.runOnUiQueueThread(
        () -> {
          WritableArray arr = Arguments.createArray();
          for (double value : data) arr.pushDouble(value);
          reactContext
              .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
              .emit(EVENT_NAME, arr);
        });
  }

  private static void fft(double[] re, double[] im) {
    int n = re.length;
    for (int i = 1, j = 0; i < n; i++) {
      int bit = n >> 1;
      for (; (j & bit) != 0; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        double tr = re[i];
        re[i] = re[j];
        re[j] = tr;
        double ti = im[i];
        im[i] = im[j];
        im[j] = ti;
      }
    }
    for (int len = 2; len <= n; len <<= 1) {
      double angle = -2.0 * Math.PI / len;
      double wlenRe = Math.cos(angle);
      double wlenIm = Math.sin(angle);
      for (int i = 0; i < n; i += len) {
        double wRe = 1.0;
        double wIm = 0.0;
        int half = len >> 1;
        for (int k = 0; k < half; k++) {
          int u = i + k;
          int v = i + k + half;
          double vRe = re[v] * wRe - im[v] * wIm;
          double vIm = re[v] * wIm + im[v] * wRe;
          double uRe = re[u];
          double uIm = im[u];
          re[u] = uRe + vRe;
          im[u] = uIm + vIm;
          re[v] = uRe - vRe;
          im[v] = uIm - vIm;
          double nextWRe = wRe * wlenRe - wIm * wlenIm;
          double nextWIm = wRe * wlenIm + wIm * wlenRe;
          wRe = nextWRe;
          wIm = nextWIm;
        }
      }
    }
  }

  private void computeSpectrum(byte[] waveform, int sampleRate) {
    if (waveform == null || waveform.length < 64) return;
    int copyLen = Math.min(waveform.length, FFT_SIZE);
    if (window.length != copyLen) {
      window = new double[copyLen];
      for (int i = 0; i < copyLen; i++) {
        window[i] = 0.5 * (1.0 - Math.cos(2.0 * Math.PI * i / (copyLen - 1)));
      }
    }
    for (int i = 0; i < FFT_SIZE; i++) {
      fftRe[i] = 0.0;
      fftIm[i] = 0.0;
    }
    double windowSum = 0.0;
    for (int i = 0; i < copyLen; i++) {
      double sample = ((waveform[i] & 0xFF) - 128) / 128.0;
      fftRe[i] = sample * window[i];
      windowSum += window[i];
    }
    fft(fftRe, fftIm);
    int halfN = FFT_SIZE / 2;
    for (int i = 0; i < halfN; i++) {
      double re = fftRe[i];
      double im = fftIm[i];
      magnitudes[i] = Math.sqrt(re * re + im * im) / (windowSum + 1e-9);
    }
    int sr = sampleRate > 0 ? sampleRate : 48000;
    double freqLow = MIN_FREQ;
    double freqHigh = sr * 0.48;
    double logLow = Math.log(freqLow);
    double logHigh = Math.log(freqHigh);
    int halfBands = bandCount / 2;
    if (rawBands.length != halfBands) rawBands = new double[halfBands];
    for (int b = 0; b < halfBands; b++) {
      double t1 = (double) b / halfBands;
      double t2 = (double) (b + 1) / halfBands;
      double f1 = Math.exp(logLow + (logHigh - logLow) * t1);
      double f2 = Math.exp(logLow + (logHigh - logLow) * t2);
      int bin1 = Math.max(1, (int) (f1 * FFT_SIZE / sr));
      int bin2 = Math.min(halfN - 1, (int) (f2 * FFT_SIZE / sr));
      if (bin2 <= bin1) bin2 = bin1 + 1;
      double sum = 0.0;
      for (int k = bin1; k < bin2; k++) sum += magnitudes[k];
      double avg = sum / (bin2 - bin1);
      double db = 20.0 * Math.log10(avg + 1e-6);
      rawBands[b] = Math.max(0.0, Math.min(1.0, (db - DB_FLOOR) / DB_RANGE));
    }
    if (halfBands > 2) {
      double prev = rawBands[0];
      for (int b = 1; b + 1 < halfBands; b++) {
        double cur = rawBands[b];
        rawBands[b] = (prev + 2.0 * cur + rawBands[b + 1]) * 0.25;
        prev = cur;
      }
    }
    for (int i = 0; i < halfBands; i++) {
      double value = rawBands[i];
      int leftIndex = halfBands - 1 - i;
      int rightIndex = halfBands + i;
      double left = spectrumData[leftIndex];
      double right = spectrumData[rightIndex];
      left += (value - left) * (value > left ? ATTACK : RELEASE);
      right += (value - right) * (value > right ? ATTACK : RELEASE);
      spectrumData[leftIndex] = left;
      spectrumData[rightIndex] = right;
    }
  }
}
