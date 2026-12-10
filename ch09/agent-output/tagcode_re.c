/* tagcode.exe 재구현 — tagcode_spec.md 명세 기반 */
#include <stdio.h>
#include <stdint.h>

int main(int argc, char **argv) {
    if (argc < 2) {                       /* 명세 #2 */
        puts("usage: tagcode <text>");
        return 1;
    }
    const unsigned char *p = (const unsigned char *)argv[1]; /* 명세 #3, #5 */
    uint32_t code;
    const char *grade;

    if (*p == 0) {                        /* 명세 #8 */
        code = 0x1234;
        grade = "SILVER";
    } else {
        uint32_t h = 0x1234;              /* 명세 #4 */
        for (; *p; ++p) {                 /* 명세 #6 */
            uint32_t t = h * 31u + (uint32_t)*p;
            h = (t >> 7) ^ t;
        }
        code = h % 10000u;                /* 명세 #7 */
        if (code > 8999u)      grade = "PLATINUM";   /* 명세 #9 */
        else if (code > 6999u) grade = "GOLD";
        else if (code >= 4000u) grade = "SILVER";
        else                   grade = "BRONZE";
    }
    printf("code=%04u grade=%s\n", (unsigned)code, grade); /* 명세 #11 */
    return 0;
}
