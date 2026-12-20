// Root-installed, fail-closed launcher for untrusted npm and Expo work.
// The fixture build is disposable and must never be installed.
#define _GNU_SOURCE
#include <errno.h>
#include <dirent.h>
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
#define INSTALL_SCRATCH "/var/lib/tk-money-preview/install-runtime"
#define EXPO_TOKEN_DIR "/etc/tk-money-preview"
#define EXPO_TOKEN_FILE "expo-token"
#define EXPO_RUNTIME_HOME "/var/lib/tk-money-preview/runtime/expo-home"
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
                    const char *expo, bool auth, bool writable_source) {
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
  allow(ruleset, root, read_rights | (writable_source ? write_rights : 0));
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

static void environment(const char *scratch, const char *home, const char *owner,
                        const char *slug, const char *project) {
  if (clearenv() || setenv("PATH", "/usr/local/bin:/usr/bin:/bin", 1) ||
      setenv("HOME", home, 1) ||
      setenv("TMPDIR", scratch, 1) ||
      setenv("npm_config_cache", scratch, 1) ||
      setenv("XDG_CACHE_HOME", scratch, 1) ||
      setenv("LANG", "C.UTF-8", 1) || setenv("CI", "false", 1) ||
      setenv("EXPO_NO_TELEMETRY", "1", 1)) deny("environment reset failed");
  if (owner && (setenv("EXPO_OWNER", owner, 1) || setenv("EXPO_SLUG", slug, 1) ||
                setenv("EAS_PROJECT_ID", project, 1))) deny("Expo identity denied");
}

static void close_fds(void) {
  if (syscall(SYS_close_range, 3U, ~0U, 0U)) deny("descriptor closure failed");
}

#ifndef TK_PREVIEW_FIXTURE
// The parent and file are provisioned by a trusted root operator. Open the
// fixed basename relative to a verified directory; never follow a link.
static char *read_expo_token(void) {
  struct stat ancestor, parent, before, after, current;
  if (lstat("/etc", &ancestor) || !S_ISDIR(ancestor.st_mode) ||
      ancestor.st_uid != 0 || ancestor.st_gid != 0 || (ancestor.st_mode & 0022))
    deny("Expo token directory unsafe");
  int dir = open(EXPO_TOKEN_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
  if (dir < 0 || fstat(dir, &parent) || parent.st_uid != 0 || parent.st_gid != 0 ||
      (parent.st_mode & 0777) != 0700) deny("Expo token directory unsafe");
  int fd = openat(dir, EXPO_TOKEN_FILE, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
  if (fd < 0 || fstat(fd, &before) || !S_ISREG(before.st_mode) ||
      before.st_uid != 0 || before.st_gid != 0 || (before.st_mode & 0777) != 0600 ||
      before.st_nlink != 1 || before.st_size < 32 || before.st_size > 4096)
    deny("Expo token unavailable");
  char *value = calloc((size_t)before.st_size + 1, 1);
  if (!value) deny("Expo token unavailable");
  size_t length = 0;
  while (length < (size_t)before.st_size) {
    ssize_t count = read(fd, value + length, (size_t)before.st_size - length);
    if (count <= 0) deny("Expo token unavailable");
    length += (size_t)count;
  }
  char extra;
  if (read(fd, &extra, 1) != 0 || fstat(fd, &after) ||
      fstatat(dir, EXPO_TOKEN_FILE, &current, AT_SYMLINK_NOFOLLOW) ||
      before.st_dev != after.st_dev || before.st_ino != after.st_ino ||
      before.st_size != after.st_size || before.st_mtim.tv_sec != after.st_mtim.tv_sec ||
      before.st_mtim.tv_nsec != after.st_mtim.tv_nsec ||
      before.st_dev != current.st_dev || before.st_ino != current.st_ino)
    deny("Expo token changed");
  close(fd);
  close(dir);
  for (size_t i = 0; i < length; i++) {
    unsigned char c = (unsigned char)value[i];
    if (c < 0x21 || c > 0x7e || c == '\'' || c == '"' || c == '`' || c == '\\')
      deny("Expo token malformed");
  }
  return value;
}
#endif

#ifndef TK_PREVIEW_FIXTURE
static bool uuid_ok(const char *text);
static bool proc_ticks(pid_t pid, char *ticks, size_t capacity, char *state) {
  char path[64], buffer[4096];
  if (snprintf(path, sizeof(path), "/proc/%ld/stat", (long)pid) >= (int)sizeof(path))
    deny("process path invalid");
  int fd = open(path, O_RDONLY | O_CLOEXEC);
  if (fd < 0) {
    if (errno == ENOENT || errno == ESRCH) return false;
    deny("process identity unavailable");
  }
  ssize_t n = read(fd, buffer, sizeof(buffer) - 1);
  close(fd);
  if (n <= 0 || n >= (ssize_t)sizeof(buffer) - 1) deny("process identity invalid");
  buffer[n] = 0;
  char *fields = strrchr(buffer, ')');
  if (!fields) deny("process identity invalid");
  char *save, *token = strtok_r(fields + 1, " \t\n", &save);
  if (!token) deny("process identity invalid");
  *state = token[0];
  for (int i = 0; i < 19 && token; i++) token = strtok_r(NULL, " \t\n", &save);
  if (!token || strlen(token) >= capacity) deny("process ticks invalid");
  strcpy(ticks, token);
  for (char *p = ticks; *p; p++) if (*p < '0' || *p > '9') deny("process ticks invalid");
  return true;
}

static void cleanup_stale_attestations(int dir) {
  DIR *entries = fdopendir(dup(dir));
  if (!entries) deny("attestation scan unavailable");
  struct dirent *entry;
  unsigned count = 0;
  while ((entry = readdir(entries))) {
    if (!strcmp(entry->d_name, ".") || !strcmp(entry->d_name, "..")) continue;
    if (++count > 256) deny("attestation cleanup bound exceeded");
    const char *name = entry->d_name;
    bool staged = !strncmp(name, ".tmp-", 5);
    const char *rest = staged ? name + 5 : name;
    unsigned long pid;
    char expected[32], suffix;
    if (sscanf(rest, "%lu-%31[0-9].json%c", &pid, expected, &suffix) != 2 ||
        pid < 2 || pid > 2147483647UL) deny("attestation filename unsafe");
    char canonical[112];
    if (snprintf(canonical, sizeof(canonical), "%s%lu-%s.json",
                 staged ? ".tmp-" : "", pid, expected) >= (int)sizeof(canonical) ||
        strcmp(canonical, name)) deny("attestation filename unsafe");
    struct stat st;
    if (fstatat(dir, name, &st, AT_SYMLINK_NOFOLLOW) ||
        !S_ISREG(st.st_mode) || st.st_uid != 0 || (st.st_mode & 0022))
      deny("attestation entry unsafe");
    char actual[32], state;
    bool alive = proc_ticks((pid_t)pid, actual, sizeof(actual), &state);
    if (alive && state != 'Z' && state != 'X' && !strcmp(actual, expected)) continue;
    if (unlinkat(dir, name, 0)) deny("attestation cleanup failed");
  }
  closedir(entries);
}

static void attest_metro(const char *port, uid_t uid) {
  char boot[64], ticks[32], filename[96], stage[112], record[384], state;
  if (!proc_ticks(getpid(), ticks, sizeof(ticks), &state) || state == 'Z' || state == 'X')
    deny("process identity invalid");
  int fd = open("/proc/sys/kernel/random/boot_id", O_RDONLY | O_CLOEXEC);
  ssize_t n;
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
  cleanup_stale_attestations(dir);
  if (snprintf(filename, sizeof(filename), "%ld-%s.json", (long)getpid(), ticks) >= (int)sizeof(filename) ||
      snprintf(stage, sizeof(stage), ".tmp-%s", filename) >= (int)sizeof(stage))
    deny("attestation filename invalid");
  if (snprintf(record, sizeof(record),
      "{\"pid\":%ld,\"startTicks\":\"%s\",\"bootId\":\"%s\",\"uid\":%lu,\"port\":%s,\"root\":\"%s\"}\n",
      (long)getpid(), ticks, boot, (unsigned long)uid, port, PREVIEW_ROOT) >= (int)sizeof(record))
    deny("attestation record invalid");
  errno = 0;
  if (!fstatat(dir, filename, &st, AT_SYMLINK_NOFOLLOW) || errno != ENOENT)
    deny("attestation collision");
  fd = openat(dir, stage, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
  if (fd < 0) deny("attestation collision");
  size_t length = strlen(record);
  if (write(fd, record, length) != (ssize_t)length || fchmod(fd, 0644) || fsync(fd)) {
    close(fd);
    unlinkat(dir, stage, 0);
    deny("attestation write failed");
  }
  if (close(fd)) {
    unlinkat(dir, stage, 0);
    deny("attestation write failed");
  }
  if (renameat2(dir, stage, dir, filename, RENAME_NOREPLACE)) {
    int err = errno;
    unlinkat(dir, stage, 0);
    deny(err == EEXIST ? "attestation collision" : "attestation publish failed");
  }
  if (fsync(dir)) deny("attestation sync failed");
  close(dir);
}
#endif

#ifndef TK_PREVIEW_FIXTURE
static bool alnum_char(char c) {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9');
}
static bool ident_char(char c) {
  return alnum_char(c) || c == '-' || c == '_';
}
static bool owner_ok(const char *text) {
  size_t len = strlen(text);
  if (!len || len > 100 || !alnum_char(text[0])) return false;
  for (size_t i = 1; i < len; i++) {
    if (!ident_char(text[i])) return false;
  }
  return true;
}
static bool slug_ok(const char *text) {
  size_t len = strlen(text);
  if (!len || len > 100) return false;
  for (size_t i = 0; i < len; i++) {
    if (!ident_char(text[i])) return false;
  }
  return true;
}
static bool digits_ok(const char *text) {
  size_t len = strlen(text);
  if (!len || len > 10 || (len > 1 && text[0] == '0')) return false;
  for (size_t i = 0; i < len; i++) {
    if (text[i] < '0' || text[i] > '9') return false;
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
  if (getuid() != 0 || argc != 8 ||
      (strcmp(argv[1], "fixture") && strcmp(argv[1], "fixture-readonly")))
    deny("fixture arguments invalid");
  uid_t uid = numeric(argv[2]);
  gid_t gid = numeric(argv[3]);
  const char *root = argv[4], *scratch = argv[5], *expo = argv[6];
  if (strncmp(root, "/tmp/", 5) || strncmp(scratch, root, strlen(root)) ||
      strncmp(expo, root, strlen(root)) || argv[7][0] != '/')
    deny("fixture paths invalid");
  if (chdir(root)) deny("fixture root unavailable");
  bool writable_fixture = !strcmp(argv[1], "fixture");
  confine(root, scratch, scratch, expo, writable_fixture, writable_fixture);
  drop(uid, gid);
  environment(scratch, scratch, NULL, NULL, NULL);
  close_fds();
  char *const command[] = { "/usr/bin/python3", "-I", "-S", argv[7], NULL };
  execve(command[0], command, environ);
#else
  struct passwd *controller = getpwnam("node");
  if (!controller || getuid() != controller->pw_uid || !getuid())
    deny("trusted controller identity required");
  if (clearenv()) deny("inherited environment reset failed");
  if (argc >= 2 && !strcmp(argv[1], "signal")) {
    if (argc != 4 || !digits_ok(argv[2]) ||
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
  if (argc < 5 || argc > 6 || !owner_ok(argv[2]) || !slug_ok(argv[3]) ||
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
  char *expo_token = NULL;
  if (!install) expo_token = read_expo_token();
  if (chdir(PREVIEW_ROOT)) deny("managed checkout unavailable");
  if (metro) attest_metro(argv[5], uid);
  // npm lifecycle scripts are untrusted. They need the managed checkout and
  // scratch cache, never the Expo session in tkpreview's runtime HOME.
  const char *scratch = install ? INSTALL_SCRATCH : SCRATCH;
  const char *home = install ? INSTALL_SCRATCH : EXPO_RUNTIME_HOME;
  confine(PREVIEW_ROOT, scratch, home, worker->pw_dir, false, install);
  drop(uid, gid);
  environment(scratch, home, argv[2], argv[3], argv[4]);
  if (!install) {
    if (setenv("EXPO_NO_DOTENV", "1", 1) || setenv("EXPO_TOKEN", expo_token, 1))
      deny("Expo token unavailable");
    memset(expo_token, 0, strlen(expo_token));
    free(expo_token);
  }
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
