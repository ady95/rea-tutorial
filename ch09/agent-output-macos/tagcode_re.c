/* tagcode_re.c - reimplementation of tagcode from the REA-derived spec. */
#include <stdio.h>
#include <stdint.h>

int main(int argc, char **argv) {
    if (argc < 2) {
        puts("usage: tagcode <text>");
        return 1;
    }

    const unsigned char *p = (const unsigned char *)argv[1];
    uint32_t code;
    const char *grade = "SILVER";

    if (*p == 0) {
        code = 0x1234; /* empty input: seed printed as-is, no modulo */
    } else {
        uint32_t h = 0x1234;
        for (; *p; p++) {
            uint32_t x = (uint32_t)*p + h * 31u;
            h = x ^ (x >> 7);
        }
        code = h % 10000u;
        if (code >= 9000)
            grade = "PLATINUM";
        else if (code >= 7000)
            grade = "GOLD";
        else if (code >= 4000)
            grade = "SILVER";
        else
            grade = "BRONZE";
    }

    printf("code=%04u grade=%s\n", code, grade);
    return 0;
}
