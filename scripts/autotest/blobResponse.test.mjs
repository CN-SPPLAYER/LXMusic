import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('Android file downloads reject unwrapped bodies and report completion once', () => {
  const req = readFileSync('node_modules/rn-fetch-blob/android/src/main/java/com/RNFetchBlob/RNFetchBlobReq.java', 'utf8')
  const start = req.indexOf('case FileStorage:', req.indexOf('private void done(Response resp)'))
  const branch = req.slice(start, req.indexOf('default:', start))
  const dir = mkdtempSync(join(tmpdir(), 'blob-check-'))
  try {
    const file = join(dir, 'Download.java')
    writeFileSync(file, `class Download {
      static class ResponseBody { void bytes() {} }
      static class RealResponseBody extends ResponseBody {}
      static class RNFetchBlobFileResp extends ResponseBody {
        boolean complete;
        boolean isDownloadComplete() { return complete; }
      }
      record Response(ResponseBody body) {}
      static class RNFetchBlobConst { static String RNFB_RESPONSE_PATH = "path"; }
      String destPath = "test";
      int calls;
      boolean success;
      Download callback = this;
      void invoke(Object... args) { calls++; success = args[0] == null; }
      void check(Response resp, boolean expected) {
        calls = 0;
        final int FileStorage = 1;
        switch (1) { ${branch} }
        if (calls != 1 || success != expected) throw new AssertionError();
      }
      public static void main(String[] args) {
        Download d = new Download();
        d.check(new Response(new RealResponseBody()), false);
        RNFetchBlobFileResp file = new RNFetchBlobFileResp();
        d.check(new Response(file), false);
        file.complete = true;
        d.check(new Response(file), true);
      }
    }`)
    execFileSync('java', [file], { stdio: 'inherit' })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
