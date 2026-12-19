// Root-installed, fail-closed launcher for untrusted npm and Expo work.
// The fixture build is disposable and must never be installed.
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <grp.h>
#include <sys/stat.h>
#include <linux/landlock.h>
#include <pwd.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/syscall.h>
#include <sys/types.h>
#include <unistd.h>

#ifndef LANDLOCK_ACCESS_FS_TRUNCATE
#define LANDLOCK_ACCESS_FS_TRUNCATE (1ULL << 14)
#endif
#define PREVIEW_ROOT "/var/lib/tk-money-preview/checkout"
#define SCRATCH "/var/lib/tk-money-preview/runtime"
#define EXPO_HOME "/home/node/.expo"
#ifndef TK_PREVIEW_ATTEST_DIR
#define TK_PREVIEW_ATTEST_DIR "/run/tk-money-preview"
#endif

static const __u64 read_rights = LANDLOCK_ACCESS_FS_EXECUTE |
  LANDLOCK_ACCESS_FS_READ_FILE | LANDLOCK_ACCESS_FS_READ_DIR;
static const __u64 write_rights = LANDLOCK_ACCESS_FS_WRITE_FILE |
  LANDLOCK_ACCESS_FS_REMOVE_DIR | LANDLOCK_ACCESS_FS_REMOVE_FILE |
  LANDLOCK_ACCESS_FS_MAKE_CHAR | LANDLOCK_ACCESS_FS_MAKE_DIR |
  LANDLOCK_ACCESS_FS_MAKE_REG | LANDLOCK_ACCESS_FS_MAKE_SOCK |
  LANDLOCK_ACCESS_FS_MAKE_FIFO | LANDLOCK_ACCESS_FS_MAKE_BLOCK |
  LANDLOCK_ACCESS_FS_MAKE_SYM | LANDLOCK_ACCESS_FS_REFER |
  LANDLOCK_ACCESS_FS_TRUNCATE;

__attribute__((noreturn)) static void deny(const char *message) {
  fprintf(stderr, "PREVIEW_BOUNDARY_DENIED: %s\n", message);
  _exit(1);
}

static void allow(int ruleset, const char *path, __u64 rights) {
  int fd = open(path, O_PATH | O_CLOEXEC);
  if (fd < 0) deny("policy path unavailable");
  struct landlock_path_beneath_attr rule = { .allowed_access = rights, .parent_fd = fd };
  if (syscall(SYS_landlock_add_rule, ruleset, LANDLOCK_RULE_PATH_BENEATH, &rule, 0))
    deny("policy rule rejected");
  close(fd);
}

static void confine(const char *root, const char *scratch, const char *home,
                    const char *expo, bool auth) {
  int abi = syscall(SYS_landlock_create_ruleset, NULL, 0, LANDLOCK_CREATE_RULESET_VERSION);
  if (abi < 3) deny("Landlock ABI 3 required");
  struct landlock_ruleset_attr policy = { .handled_access_fs = read_rights | write_rights };
  int ruleset = syscall(SYS_landlock_create_ruleset, &policy, sizeof(policy), 0);
  if (ruleset < 0) deny("Landlock unavailable");
  allow(ruleset, "/usr", read_rights);
  allow(ruleset, "/etc", LANDLOCK_ACCESS_FS_READ_FILE | LANDLOCK_ACCESS_FS_READ_DIR);
  allow(ruleset, "/proc", LANDLOCK_ACCESS_FS_READ_FILE | LANDLOCK_ACCESS_FS_READ_DIR);
  allow(ruleset, "/dev/null", LANDLOCK_ACCESS_FS_READ_FILE | LANDLOCK_ACCESS_FS_WRITE_FILE);
  allow(ruleset, "/dev/urandom", LANDLOCK_ACCESS_FS_READ_FILE);
  allow(ruleset, root, read_rights | write_rights);
  allow(ruleset, scratch, read_rights | write_rights);
  allow(ruleset, home, read_rights | write_rights);
  if (auth) allow(ruleset, expo, read_rights | write_rights);
  if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) ||
      syscall(SYS_landlock_restrict_self, ruleset, 0))
    deny("confinement failed");
  close(ruleset);
}

static void drop(uid_t uid, gid_t gid) {
  if (setgroups(0, NULL) || setresgid(gid, gid, gid) || setresuid(uid, uid, uid) ||
      prctl(PR_SET_DUMPABLE, 0, 0, 0, 0)) deny("identity drop failed");
  if (getuid() != uid || geteuid() != uid || getgid() != gid || getegid() != gid)
    deny("identity changed");
}

static void environment(const char *scratch, const char *home, bool auth,
                        const char *account_home, const char *owner,
                        const char *slug, const char *project) {
  if (clearenv() || setenv("PATH", "/usr/local/bin:/usr/bin:/bin", 1) ||
      setenv("HOME", auth ? account_home : home, 1) ||
      setenv("TMPDIR", scratch, 1) ||
      setenv("LANG", "C.UTF-8", 1) || setenv("CI", "false", 1) ||
      setenv("EXPO_NO_TELEMETRY", "1", 1)) deny("environment reset failed");
  if (owner && (setenv("EXPO_OWNER", owner, 1) || setenv("EXPO_SLUG", slug, 1) ||
                setenv("EAS_PROJECT_ID", project, 1))) deny("Expo identity denied");
}

static void close_fds(void) {
  if (syscall(SYS_close_range, 3U, ~0U, 0U)) deny("descriptor closure failed");
}

#ifndef TK_PREVIEW_FIXTURE
static bool uuid_ok(const char *text);
static void attest_metro(const char *port, uid_t uid) {
  char statbuf[4096], boot[64], ticks[32], filename[96], record[384];
  int fd = open("/proc/self/stat", O_RDONLY | O_CLOEXEC);
  if (fd < 0) deny("process identity unavailable");
  ssize_t n = read(fd, statbuf, sizeof(statbuf) - 1);
  close(fd);
  if (n <= 0 || n >= (ssize_t)sizeof(statbuf) - 1) deny("process identity invalid");
  statbuf[n] = 0;
  char *fields = strrchr(statbuf, ')');
  if (!fields) deny("process identity invalid");
  char *save, *token = strtok_r(fields + 1, " \t\n", &save);
  for (int i = 0; i < 19 && token; i++) token = strtok_r(NULL, " \t\n", &save);
  if (!token || strlen(token) >= sizeof(ticks)) deny("process ticks invalid");
  strcpy(ticks, token);
  for (char *p = ticks; *p; p++) if (*p < '0' || *p > '9') deny("process ticks invalid");
  fd = open("/proc/sys/kernel/random/boot_id", O_RDONLY | O_CLOEXEC);
  if (fd < 0) deny("boot identity unavailable");
  n = read(fd, boot, sizeof(boot) - 1);
  close(fd);
  if (n < 36 || n >= (ssize_t)sizeof(boot)) deny("boot identity invalid");
  boot[n] = 0;
  boot[36] = 0;
  if (!uuid_ok(boot)) deny("boot identity invalid");
  int dir = open(TK_PREVIEW_ATTEST_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
  if (dir < 0) deny("attestation directory unavailable");
  struct stat st;
  if (fstat(dir, &st) || st.st_uid != 0 || (st.st_mode & 0022))
    deny("attestation directory unsafe");
  if (snprintf(filename, sizeof(filename), "%ld-%s.json", (long)getpid(), ticks) >= (int)sizeof(filename))
    deny("attestation filename invalid");
  if (snprintf(record, sizeof(record),
      "{\"pid\":%ld,\"startTicks\":\"%s\",\"bootId\":\"%s\",\"uid\":%lu,\"port\":%s,\"root\":\"%s\"}\n",
      (long)getpid(), ticks, boot, (unsigned long)uid, port, PREVIEW_ROOT) >= (int)sizeof(record))
    deny("attestation record invalid");
  fd = openat(dir, filename, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644);
  if (fd < 0) deny("attestation collision");
  size_t length = strlen(record);
  if (write(fd, record, length) != (ssize_t)length || fchmod(fd, 0644) || fsync(fd))
    deny("attestation write failed");
  close(fd);
  if (fsync(dir)) deny("attestation sync failed");
  close(dir);
}
#endif

#ifndef TK_PREVIEW_FIXTURE
static bool name_ok(const char *text) {
  size_t len = strlen(text);
  if (!len || len > 64) return false;
  for (size_t i = 0; i < len; i++) {
    char c = text[i];
    if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
          (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.')) return false;
  }
  return true;
}
static bool uuid_ok(const char *text) {
  if (strlen(text) != 36) return false;
  for (size_t i = 0; i < 36; i++) {
    char c = text[i];
    if (i == 8 || i == 13 || i == 18 || i == 23) {
      if (c != '-') return false;
    } else if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') ||
                 (c >= 'A' && c <= 'F'))) return false;
  }
  return true;
}
#else
static unsigned long numeric(const char *text) {
  char *end = NULL;
  errno = 0;
  unsigned long value = strtoul(text, &end, 10);
  if (errno || end == text || *end || value == 0 || value > 65535)
    deny("fixture identity invalid");
  return value;
}
#endif

int main(int argc, char **argv) {
  if (geteuid() != 0) deny("root-installed caller required");
#ifdef TK_PREVIEW_FIXTURE
  if (getuid() != 0 || argc != 8 || strcmp(argv[1], "fixture"))
    deny("fixture arguments invalid");
  uid_t uid = numeric(argv[2]);
  gid_t gid = numeric(argv[3]);
  const char *root = argv[4], *scratch = argv[5], *expo = argv[6];
  if (strncmp(root, "/tmp/", 5) || strncmp(scratch, root, strlen(root)) ||
      strncmp(expo, root, strlen(root)) || argv[7][0] != '/')
    deny("fixture paths invalid");
  if (chdir(root)) deny("fixture root unavailable");
  confine(root, scratch, scratch, expo, true);
  drop(uid, gid);
  environment(scratch, scratch, true, scratch, NULL, NULL, NULL);
  close_fds();
  char *const command[] = { "/usr/bin/python3", "-I", "-S", argv[7], NULL };
  execve(command[0], command, environ);
#else
  struct passwd *controller = getpwnam("node");
  if (!controller || getuid() != controller->pw_uid || !getuid())
    deny("trusted controller identity required");
  if (clearenv()) deny("inherited environment reset failed");
  if (argc >= 2 && !strcmp(argv[1], "signal")) {
    if (argc != 4 || !name_ok(argv[2]) ||
        (strcmp(argv[3], "SIGTERM") && strcmp(argv[3], "SIGKILL")))
      deny("signal input denied");
    // The fixed root-owned helper acquires every pidfd and rechecks all
    // worker tuples before sending any signal. It never loads PR source.
    if (setenv("PATH", "/usr/bin:/bin", 1) ||
        setenv("HOME", "/nonexistent", 1)) deny("signal environment denied");
    close_fds();
    char *const command[] = { "/usr/bin/python3", "-I", "-S",
      "/usr/local/libexec/tk-money-preview/signal-owned-metro.py",
      argv[2], argv[3], NULL };
    execve(command[0], command, environ);
    deny("signal helper unavailable");
  }
  if (argc < 5 || argc > 6 || !name_ok(argv[2]) || !name_ok(argv[3]) ||
      !uuid_ok(argv[4])) deny("preview arguments invalid");
  bool install = !strcmp(argv[1], "install");
  bool whoami = !strcmp(argv[1], "whoami");
  bool metro = !strcmp(argv[1], "metro");
  if ((!install && !whoami && !metro) || (metro != (argc == 6)))
    deny("preview operation denied");
  if (metro && strcmp(argv[5], "8081") && strcmp(argv[5], "8082") &&
      strcmp(argv[5], "8083") && strcmp(argv[5], "8084") &&
      strcmp(argv[5], "8085")) deny("preview port denied");
  struct passwd *worker = getpwnam("tkpreview");
  if (!worker || !worker->pw_uid || !worker->pw_gid) deny("preview UID unavailable");
  uid_t uid = worker->pw_uid;
  gid_t gid = worker->pw_gid;
  if (chdir(PREVIEW_ROOT)) deny("managed checkout unavailable");
  if (metro) attest_metro(argv[5], uid);
  confine(PREVIEW_ROOT, SCRATCH, worker->pw_dir, EXPO_HOME, !install);
  drop(uid, gid);
  environment(SCRATCH, worker->pw_dir, !install, "/home/node", argv[2], argv[3], argv[4]);
  close_fds();
  if (install) {
    char *const command[] = { "/usr/local/bin/npm", "ci", "--no-audit", "--no-fund", NULL };
    execve(command[0], command, environ);
  } else if (whoami) {
    char *const command[] = { PREVIEW_ROOT "/node_modules/.bin/expo", "whoami", NULL };
    execve(command[0], command, environ);
  } else {
    char *const command[] = { "/usr/local/bin/npm", "run", "mobile", "--", "--port", argv[5], NULL };
    execve(command[0], command, environ);
  }
#endif
  deny("preview executable unavailable");
}
