// Install root-owned as node's login shell after a separately approved rebuild.
// sshd invokes this program before a remote command: no writable Bash profile
// or inherited provider variable reaches that command.
#define _GNU_SOURCE
#include <pwd.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static void deny(void) {
  fputs("PREVIEW_SSH_STARTUP_DENIED\n", stderr);
  _exit(1);
}

int main(int argc, char **argv) {
  if (argc != 1 && !(argc == 3 && strcmp(argv[1], "-c") == 0 && argv[2][0])) deny();
  struct passwd *user = getpwuid(getuid());
  if (!user || strcmp(user->pw_name, "node") || strcmp(user->pw_dir, "/home/node")) deny();
  const char *term = getenv("TERM");
  char safe_term[65] = {0};
  if (term && strlen(term) < sizeof(safe_term) &&
      strspn(term, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_") == strlen(term))
    memcpy(safe_term, term, strlen(term) + 1);
  if (clearenv() || setenv("HOME", "/home/node", 1) || setenv("USER", "node", 1) ||
      setenv("LOGNAME", "node", 1) || setenv("PATH", "/usr/local/bin:/usr/bin:/bin", 1) ||
      setenv("LANG", "C.UTF-8", 1)) deny();
  if (safe_term[0] && setenv("TERM", safe_term, 1)) deny();
  if (argc == 1) {
    char *const command[] = { "/bin/bash", "--noprofile", "--norc", NULL };
    execv(command[0], command);
  } else {
    char *const command[] = { "/bin/bash", "--noprofile", "--norc", "-c", argv[2], NULL };
    execv(command[0], command);
  }
  deny();
}
