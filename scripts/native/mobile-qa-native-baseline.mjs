import { createHash } from 'node:crypto';

// Trusted policy data: exact main 933575c, reviewed PR40 bc648bb, and
// the PR26 Expo 58.1.4 lock and reviewed Expo 58.1.5 patch tuple. Keep each tuple exact.
// Never obtain compatibility decisions from the selected app's scripts.
const COMMON = {
  "node_modules/react-native": {
    "version": "0.88.2",
    "resolved": "https://registry.npmjs.org/react-native/-/react-native-0.88.2.tgz",
    "integrity": "sha512-+J5vQDLtZWLqqF5He+ooqJsM9ghSIGFBocxAmzP7g7Im1O5QN9i0DLDRSa1p4bqzU3vQkP8ZDHA5K0ngS6bxXA=="
  },
  "node_modules/@react-native/gradle-plugin": {
    "version": "0.88.2",
    "resolved": "https://registry.npmjs.org/@react-native/gradle-plugin/-/gradle-plugin-0.88.2.tgz",
    "integrity": "sha512-xNPYO7Tr+hysP10RhQELi7V7Ljn5ku446unSBpe07yVRMDy3xQSK75by99U0BM85NKh+CdMWHBFhts4IRcUMDA=="
  },
  "node_modules/@expo/config-plugins": {
    "version": "58.0.14",
    "resolved": "https://registry.npmjs.org/@expo/config-plugins/-/config-plugins-58.0.14.tgz",
    "integrity": "sha512-2R96Wy16bE3tty+LibRcYQf/0EuX1UvlmdlQfcsE1YuGiBzjAAX0pUATzys+J8+V7iSmohRITAWNOrjR/42yFQ=="
  },
  "node_modules/@expo/prebuild-config": {
    "version": "58.0.21",
    "resolved": "https://registry.npmjs.org/@expo/prebuild-config/-/prebuild-config-58.0.21.tgz",
    "integrity": "sha512-FFM5R2LbcIww0+eBVpT/Ba3Wh/nOEDOMgGXRJdoQZVUfkZXyPA2pWvhOzWD2Ze6mDZG1aDEEiaeyJZ92d3pRMQ=="
  }
};
const REVIEWED = {
  "58.1.2": {
    "direct": {
      "expo": "~58.1.2",
      "expo-router": "~58.0.35",
      "expo-sqlite": "~58.0.18",
      "react-native": "0.88.2"
    },
    "packages": {
      "node_modules/@expo/metro": {
        "version": "58.1.0",
        "resolved": "https://registry.npmjs.org/@expo/metro/-/metro-58.1.0.tgz",
        "integrity": "sha512-Jlhr3NkB1gDIngjy0kq4yT5TyQQvOLTjl8FZw6wOVQ4RM/Xdqcy8A2h1blmt0j2TdBo6FQcLsRmDh8lmxzcmpA=="
      },
      "node_modules/@expo/metro-config": {
        "version": "58.0.26",
        "resolved": "https://registry.npmjs.org/@expo/metro-config/-/metro-config-58.0.26.tgz",
        "integrity": "sha512-b3VNI6DWCHiT8KFJENQ/t1qeA/ww07iC6xIi9DMKmUYdTiK6sH5cfvIrMgxOgTdxJ70ucW36ZVR8dA0VVW7lRQ=="
      },
      "node_modules/@expo/metro-file-map": {
        "version": "58.0.9",
        "resolved": "https://registry.npmjs.org/@expo/metro-file-map/-/metro-file-map-58.0.9.tgz",
        "integrity": "sha512-KK36r4ehplwivNzh4pbODp6RMvG3KHQOtWKDjS17r/t06RQlvl7+v457OCe7o80xtNNPD5k3q+wYYdHpJAaPQw=="
      },
      "node_modules/@expo/metro/node_modules/metro": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro/-/metro-0.88.1.tgz",
        "integrity": "sha512-09CrFciy6p6GD0ZZRFs4RS2DIxVYOu49ddagp7UGVd/Nk1Z7GJfhouiZkrnrsWWNB9EixbbZVPV/5G6Dl1wPyg=="
      },
      "node_modules/@expo/metro/node_modules/metro-babel-transformer": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-babel-transformer/-/metro-babel-transformer-0.88.1.tgz",
        "integrity": "sha512-UYUqDS6zL2UM09HktxrV4nYyNQxjAoEjW0B4zIFWMy+V4U3cmWhmXC+PLIMd6Tx24ZNw6mlXQnRuTAaAtu8ICQ=="
      },
      "node_modules/@expo/metro/node_modules/metro-cache": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-cache/-/metro-cache-0.88.1.tgz",
        "integrity": "sha512-AjCfGFpmnv0Phdkbjo9ALQZ+I9u9d8E92vStMSJcFOx4isKzZHvej46DOliF4Xx8HEC8vx2eyWWOlK/xyxWkxA=="
      },
      "node_modules/@expo/metro/node_modules/metro-cache-key": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-cache-key/-/metro-cache-key-0.88.1.tgz",
        "integrity": "sha512-vSZYpThaTMenlpNYVWF2SQNqknNwS5MKI0YDavM4m/X/gYPm5RdwOeHdioRQ9iEvdIAbhNSqLGN+XP5To6CDpA=="
      },
      "node_modules/@expo/metro/node_modules/metro-config": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-config/-/metro-config-0.88.1.tgz",
        "integrity": "sha512-PMPPNSOX+nSBNsAf1X5k+VkQlMGuTOIYab5e6KmH9viMwRpDLkZG+pBsJFM+ptWCeGZcpCOEQsKL9Q4tC2zG2w=="
      },
      "node_modules/@expo/metro/node_modules/metro-core": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-core/-/metro-core-0.88.1.tgz",
        "integrity": "sha512-+RiI8FpWSN5cgu7mMmB6obPhs5wI7HL2+D4KG765XabVw8qhclgZupWyGC2uf5kGhK6qKfzkSDyqb4BfwxEkFQ=="
      },
      "node_modules/@expo/metro/node_modules/metro-file-map": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-file-map/-/metro-file-map-0.88.1.tgz",
        "integrity": "sha512-/biccjtClNFI8HLV5H13Dowfh7/x7SVg7R1KVsdzyL3CkhPTEHctxMla+SoaYToGd2P7MZtgS6Q0X9//1HHF4Q=="
      },
      "node_modules/@expo/metro/node_modules/metro-minify-terser": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-minify-terser/-/metro-minify-terser-0.88.1.tgz",
        "integrity": "sha512-gXfnv+KG1nyfqoHcYi5fkpJ7XFjYn3u743gPb14RFaTEdv1Kcmyi33Y6pso8gJahrigH2IOTOr/Wp22LgZokgg=="
      },
      "node_modules/@expo/metro/node_modules/metro-resolver": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-resolver/-/metro-resolver-0.88.1.tgz",
        "integrity": "sha512-yoX9Z96IFfI0y0pFv8NGrHQedkQBdRvGn8oQt8Y99Bx0g2Ee06FUS5eqLThDcvcauQjvQkcsQ9lCsWMnyKMp6w=="
      },
      "node_modules/@expo/metro/node_modules/metro-runtime": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-runtime/-/metro-runtime-0.88.1.tgz",
        "integrity": "sha512-hunR8xhsUkzv/FERDDODijnSNACLEAAg1Lq+rdeOMMAoFXSRT+DhYiaSdffupQs7+QvZtQeKZYHiB/5cgys5GQ=="
      },
      "node_modules/@expo/metro/node_modules/metro-source-map": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-source-map/-/metro-source-map-0.88.1.tgz",
        "integrity": "sha512-uoCr5jd/IKtCKdwsCcV0tIFJ7kEzI9OmIHrbvryWo8WnNt26pcQ/1YaVvk84SSD00ZVE66tFa06GxrIKERCpcQ=="
      },
      "node_modules/@expo/metro/node_modules/metro-symbolicate": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-symbolicate/-/metro-symbolicate-0.88.1.tgz",
        "integrity": "sha512-LmZAfmcFFuezMt6/6BAKoywD7/YIKbgR0ACtRpAVvX/RJSP1ShKMEPGQYaa9p6fl5v2EfkKgjSRh8EKqu/R74A=="
      },
      "node_modules/@expo/metro/node_modules/metro-transform-plugins": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-transform-plugins/-/metro-transform-plugins-0.88.1.tgz",
        "integrity": "sha512-L5dbVayzMG7313a3mfT8FTcGKszokqW1PfdFbtn3752oV5o0XmqyAurGsW7pPDnDpUg97YyVaFDsJQUAXde4SQ=="
      },
      "node_modules/@expo/metro/node_modules/metro-transform-worker": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/metro-transform-worker/-/metro-transform-worker-0.88.1.tgz",
        "integrity": "sha512-z72v4RG4GB5ZbvIox+0h9fln/PIF8uZhNcu0zHTrarup62GsNtjtbNZTlvsMFJUxcfbBZvIUHx3gW8eGBUD+CQ=="
      },
      "node_modules/@expo/metro/node_modules/ob1": {
        "version": "0.88.1",
        "resolved": "https://registry.npmjs.org/ob1/-/ob1-0.88.1.tgz",
        "integrity": "sha512-gvy1XbtbGSP+V2+JqcCleF8ITat+5t3I9cimDQcBxEPSjPehHgur7LjHfgempIWWVo1RywxykwSBHIC8jojBLg=="
      },
      "node_modules/babel-preset-expo": {
        "version": "58.0.29",
        "resolved": "https://registry.npmjs.org/babel-preset-expo/-/babel-preset-expo-58.0.29.tgz",
        "integrity": "sha512-y+WdXRb2XrxXEtZ4NqMftV+amwfrzN+2Ok/OhHL6W89aZEdn9HXCoTrRVyU4sXRAJ6P/wy2B5Jzr/YPExkksCA=="
      },
      "node_modules/expo": {
        "version": "58.1.2",
        "resolved": "https://registry.npmjs.org/expo/-/expo-58.1.2.tgz",
        "integrity": "sha512-zun8n8D56MR683MG+Pa79aqEXCgXBYSlnuzXQ27/plcyFXUo6zeRl8It2azjlyb3igpFBVpFTVOfFXRtI6rlHw=="
      },
      "node_modules/expo-file-system": {
        "version": "58.0.17",
        "resolved": "https://registry.npmjs.org/expo-file-system/-/expo-file-system-58.0.17.tgz",
        "integrity": "sha512-mNZxnkn/8EtzbjspqUU1zv8Vsdr7xWr2QBF+KkzGdzAk+G6vpaP34qKHluNG/fEqTCoW1duDMUgf16WhYUon8g=="
      },
      "node_modules/expo-modules-core": {
        "version": "58.2.1",
        "resolved": "https://registry.npmjs.org/expo-modules-core/-/expo-modules-core-58.2.1.tgz",
        "integrity": "sha512-OxjaJ0/v+PbnAY0UDNa5MY2WOSt+y/ma1ctQZYxJIGnAEi5AJahZ353mlLoblCNbJDENbcxEwFRkXcqal5qGkw=="
      },
      "node_modules/expo-router": {
        "version": "58.0.35",
        "resolved": "https://registry.npmjs.org/expo-router/-/expo-router-58.0.35.tgz",
        "integrity": "sha512-ZOjwZXo6URyOTNocpBySwwOsnCMEVuY3CJyre27tMj7K4KW/CCG+29X1AiN6GadN8LTYchdIz1rlYsaY6mjEUw=="
      },
      "node_modules/expo-sqlite": {
        "version": "58.0.18",
        "resolved": "https://registry.npmjs.org/expo-sqlite/-/expo-sqlite-58.0.18.tgz",
        "integrity": "sha512-EbRG/tb4Q+M28sZUY+58TSRrj/bK3RBOoGG8xXeobOJnMuBCMhstoKZlTJpu79ydzqURO5TXdbVhqk9suh39rQ=="
      },
      "node_modules/expo/node_modules/@expo/cli": {
        "version": "58.1.24",
        "resolved": "https://registry.npmjs.org/@expo/cli/-/cli-58.1.24.tgz",
        "integrity": "sha512-NqK77SSO+kse8s8QQpQPLzySuvp2Ja6tx1ROoCc/H05SwD0DngiCPvMhi0KiNH90D/X8y7eRfHKcEelVgKlwkg=="
      },
      "node_modules/expo/node_modules/@expo/cli/node_modules/@expo/router-server": {
        "version": "58.0.26",
        "resolved": "https://registry.npmjs.org/@expo/router-server/-/router-server-58.0.26.tgz",
        "integrity": "sha512-VRUGHN6B84yB5wRBGkl4gOt4CyXYXiTn5vzFWXWWBKapDNocrfqgVvwwFktosTe+zE7Ad24vukmMt4TEXF2XNQ=="
      },
      "node_modules/expo/node_modules/@expo/ws-tunnel": {
        "version": "2.1.1",
        "resolved": "https://registry.npmjs.org/@expo/ws-tunnel/-/ws-tunnel-2.1.1.tgz",
        "integrity": "sha512-Nh9AS0LvKNoO7eXbXL5SSASvDHwztosEdEwCAg40fUYBn7vD/jO1v5BCNcTCIzuvj08lMvm+VBLcvYPjmv2Z9w=="
      },
      "node_modules/fetch-nodeshim": {
        "version": "0.4.11",
        "resolved": "https://registry.npmjs.org/fetch-nodeshim/-/fetch-nodeshim-0.4.11.tgz",
        "integrity": "sha512-mdKkKZtNfL3PAK940FSnTgA5XhsGP2IZTE4mv6UoJxixPnslS2oG02Oz06BzH88QwDOJtXRaFqABIJ2Zha6h2A=="
      }
    },
    "templateSha256": "8f6c64885a9392665c5079657fca3813286256f77d1f62dc2834394efab22aef"
  },
  "58.1.3": {
    "direct": {
      "expo": "~58.1.3",
      "expo-router": "~58.1.0",
      "expo-sqlite": "~58.0.19",
      "react-native": "0.88.2"
    },
    "packages": {
      "node_modules/@expo/metro": {
        "version": "58.1.1",
        "resolved": "https://registry.npmjs.org/@expo/metro/-/metro-58.1.1.tgz",
        "integrity": "sha512-E6qS+VoW0ENoND+1EYV+LGvflXwFgWB7ZoyQj7o6jdTl1NlpmWf4Jz/Qeu1yrmNd2CEuUQlxOTjJ44J32oqSFQ=="
      },
      "node_modules/@expo/metro-config": {
        "version": "58.0.27",
        "resolved": "https://registry.npmjs.org/@expo/metro-config/-/metro-config-58.0.27.tgz",
        "integrity": "sha512-P6fbE/O/YB0gtb9g7mBfHdJK39Uo6dDu3FZsctgpdewJRYdB6FWcGRAd3AWBef4Wg/x29kTx5UzEfnWXpWFt7Q=="
      },
      "node_modules/@expo/metro-file-map": {
        "version": "58.0.10",
        "resolved": "https://registry.npmjs.org/@expo/metro-file-map/-/metro-file-map-58.0.10.tgz",
        "integrity": "sha512-GMG9/aKPNsm+NVSlOAPWYOwbOE+zpP3E6R0hGVNCAO+ZSiiEPvdKaL3JdmNIL3Y/AzjD8GLXm0sIJG1ndWEdwg=="
      },
      "node_modules/@expo/metro/node_modules/metro": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro/-/metro-0.88.2.tgz",
        "integrity": "sha512-50zgYtEdV4R9XSn5zbfM/BWrbtQLcpj6Bhp73duORlgJzHX3LDkNwQylFPV2XopZXzBOsT046vkcoPP9dJcEAA=="
      },
      "node_modules/@expo/metro/node_modules/metro-babel-transformer": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-babel-transformer/-/metro-babel-transformer-0.88.2.tgz",
        "integrity": "sha512-Q5S8vRsdwpR35oAkcjxE2NZxXrYIBJPSKq7uptPn/YdG7iKD+QmN5rglFHr7dtGuRBEEimWya3uSuyULd+3nDg=="
      },
      "node_modules/@expo/metro/node_modules/metro-cache": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-cache/-/metro-cache-0.88.2.tgz",
        "integrity": "sha512-GVkkbIi3nDB0BRC6hGsoWOPRyGIsT3iY44qGIOwNJZGnXG6i+wzlviMu5awZ6j/u9P1EsTukpmIYsUO/ZSUwqw=="
      },
      "node_modules/@expo/metro/node_modules/metro-cache-key": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-cache-key/-/metro-cache-key-0.88.2.tgz",
        "integrity": "sha512-rqFt47fvKPVFUDqxB+8vZV7nuqzLSTJWl56iJ9QMCENszWl2f5ff7jmnxH4hOXb88Zff1N+jnCaD71MiX1gM8Q=="
      },
      "node_modules/@expo/metro/node_modules/metro-config": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-config/-/metro-config-0.88.2.tgz",
        "integrity": "sha512-fb814JpkQ968WnOKuK/KE2atPvqobadCIwRu8Elg+Gb/EoiWLTFlcu4reLc5Flq2tcsMSJcKqTDhBBqBOr6Gig=="
      },
      "node_modules/@expo/metro/node_modules/metro-core": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-core/-/metro-core-0.88.2.tgz",
        "integrity": "sha512-r/0fKGrDLMPJtuLE+qR9/a+gp3snl19wgUo0fKE67g7CDMby9P76N+LZXsBpv2nYpoD0LEOwdb4sHfpf4RByog=="
      },
      "node_modules/@expo/metro/node_modules/metro-file-map": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-file-map/-/metro-file-map-0.88.2.tgz",
        "integrity": "sha512-0xE0q8zfhq7XBAOCLLLD1TQe+OSkpelbehUf/8n4oqKkPwaCuWNJ4NAgbAqgndOLFZEHZwxZlHSY0ngqJ+ztrw=="
      },
      "node_modules/@expo/metro/node_modules/metro-minify-terser": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-minify-terser/-/metro-minify-terser-0.88.2.tgz",
        "integrity": "sha512-kEg8oDKeIUBbnctNpzcnr4PhkIdQE/McTDGZpnjQ622GkacSKjcYmYkfhymNCklciv38ov/f2nqndZrqvf61cg=="
      },
      "node_modules/@expo/metro/node_modules/metro-resolver": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-resolver/-/metro-resolver-0.88.2.tgz",
        "integrity": "sha512-P6n85F1D38WQqNW+/3DL8vNwH0bXzd+65n+E/SX35H6gfFigAn3kB51mHZ8eEvp9vCu6XUbByn/vWUdMAdRbMg=="
      },
      "node_modules/@expo/metro/node_modules/metro-runtime": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-runtime/-/metro-runtime-0.88.2.tgz",
        "integrity": "sha512-BFZZLrdLDWbu92dtRCus3azs/uKUWyl8RwlulVXc99pKFQuuryXrqHtAEFJw3hr//ymDEnIFbg3L6rqXIPbQsg=="
      },
      "node_modules/@expo/metro/node_modules/metro-source-map": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-source-map/-/metro-source-map-0.88.2.tgz",
        "integrity": "sha512-V4uPd/rWFWwyPo39r8IioSHOPWphN9nk+3DYIGxREyXqBeOaIqH32PSoJBnyuMtEvIjldTrZwg2o4PJrYDx1rA=="
      },
      "node_modules/@expo/metro/node_modules/metro-symbolicate": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-symbolicate/-/metro-symbolicate-0.88.2.tgz",
        "integrity": "sha512-/FrFjI8UR1QR/FOD+UJgEn5CMnT/jGA8Xusn19Lt1ZgJrTt9F9Ht437cLnHudsQRy72jXzDGuaZdAG6Q/QPASw=="
      },
      "node_modules/@expo/metro/node_modules/metro-transform-plugins": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-transform-plugins/-/metro-transform-plugins-0.88.2.tgz",
        "integrity": "sha512-kSqMCcHZUMnZezb9vmM0Foyaok25/ORgjgcDbxqLRbGNG2GHMB5oislVKk7KPXqVL9qp4TZv0/hr8aaw0t+5Pg=="
      },
      "node_modules/@expo/metro/node_modules/metro-transform-worker": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/metro-transform-worker/-/metro-transform-worker-0.88.2.tgz",
        "integrity": "sha512-JCa1rvoNMxIImuphXCEDX4gMD9H++AqrMg6lE+S5zRWZ4c1yyzmi5rEyahi1OBwHfNqerpP958+uAgqphnrLFg=="
      },
      "node_modules/@expo/metro/node_modules/ob1": {
        "version": "0.88.2",
        "resolved": "https://registry.npmjs.org/ob1/-/ob1-0.88.2.tgz",
        "integrity": "sha512-fJTrdLyxHICn3qSI6ozl1fiMueJt7/JEju1tgTMLKi6ulPYZfKICa7xclUge+jDtMJosJ5wiGYBW7D52WjDCsg=="
      },
      "node_modules/babel-preset-expo": {
        "version": "58.0.30",
        "resolved": "https://registry.npmjs.org/babel-preset-expo/-/babel-preset-expo-58.0.30.tgz",
        "integrity": "sha512-aNYbWShQq7CeCOxRf8wgGce4zTxvksarfITo7IVvY4IE28f2xAUakpSXJbrDPYMsiGLx6y/8Saw/4eitAJsNDg=="
      },
      "node_modules/expo": {
        "version": "58.1.3",
        "resolved": "https://registry.npmjs.org/expo/-/expo-58.1.3.tgz",
        "integrity": "sha512-PPxJMkmJGXoS4CdKCkrkMWwQQSGiP5tvh77/CLf4EofjJD3la1+1h77iAve2kMFBMqo72xNKnofuzrKuT6/rkw=="
      },
      "node_modules/expo-file-system": {
        "version": "58.0.18",
        "resolved": "https://registry.npmjs.org/expo-file-system/-/expo-file-system-58.0.18.tgz",
        "integrity": "sha512-x8gMl8RBXXyJQQ1LYQj3QzIJEwwyKuu3FSzbUTeQRyk5qBjAZ8BfiDT2qJob45mPx5iBCPzCiQkmw4xeI3SR4Q=="
      },
      "node_modules/expo-modules-core": {
        "version": "58.2.2",
        "resolved": "https://registry.npmjs.org/expo-modules-core/-/expo-modules-core-58.2.2.tgz",
        "integrity": "sha512-Co2Z5Z1cltmUrI1Qa1UkfpZt6SWml4BGPDSxcf7RnEgdG9BC04lfCAch2dwDWbQC2uBf8/wvVEuV2tJlN7p+wg=="
      },
      "node_modules/expo-router": {
        "version": "58.1.0",
        "resolved": "https://registry.npmjs.org/expo-router/-/expo-router-58.1.0.tgz",
        "integrity": "sha512-OHWcxY3RcG8QoNa/SvLK4JNJ1oWN73HGVM9uDeB83/zQ6EsuiSOSBsqCkwsoL0iS8yKX8IwIrXN+QEzOtUn19w=="
      },
      "node_modules/expo-sqlite": {
        "version": "58.0.19",
        "resolved": "https://registry.npmjs.org/expo-sqlite/-/expo-sqlite-58.0.19.tgz",
        "integrity": "sha512-h9BHTXQFdl/u41W6J8ftFQcxCn2D8AWSdi3hBDOeoMc+da+emEVWwQZJ98z8Q4LPyYt/icgYcHUAmr3FfIghyg=="
      },
      "node_modules/expo/node_modules/@expo/cli": {
        "version": "58.1.25",
        "resolved": "https://registry.npmjs.org/@expo/cli/-/cli-58.1.25.tgz",
        "integrity": "sha512-cyT4hGA4zYJ3i6Oh70vRvA6tkICQSctOwMazphWHbDkrrl3otZUw9qQfBm+04JlzO1xA/AxlUliVUe+DpPolHg=="
      },
      "node_modules/expo/node_modules/@expo/cli/node_modules/@expo/router-server": {
        "version": "58.0.27",
        "resolved": "https://registry.npmjs.org/@expo/router-server/-/router-server-58.0.27.tgz",
        "integrity": "sha512-9aia4t6Vkcab+cZa19wpxUEMAvUotLWSSkpaG3XgPPBl7wCYb/wJQ6VizuVpLI4xaUZQkjq9+lO16xYgsYS3Iw=="
      },
      "node_modules/expo/node_modules/@expo/ws-tunnel": {
        "version": "2.1.2",
        "resolved": "https://registry.npmjs.org/@expo/ws-tunnel/-/ws-tunnel-2.1.2.tgz",
        "integrity": "sha512-rL1m6Foo2nsgjT2FTXGJv29ctNopCfNxiP1TRntI4ZJt2+CVAi4S91+9eRHyoBdp/0sAM9XGFEt5poVaiHPziQ=="
      },
      "node_modules/fetch-nodeshim": {
        "version": "0.4.12",
        "resolved": "https://registry.npmjs.org/fetch-nodeshim/-/fetch-nodeshim-0.4.12.tgz",
        "integrity": "sha512-DxrjbMfYLxVX6jxRDewznK5LqRftGWVt+BWCmz/07iQZ4YswOOiIclmyWfzACC9/f/lShnBqVky+HBMSrVvy0g=="
      }
    },
    "templateSha256": "aa850cf5a21855637e8c5c4ca33d517c841b8f1664a5888e8dd0e1ec02369c32"
  }
};

// Exact SDK 58.1.4 patch tuple, reviewed against the locked registry tarballs.
// Reuse only unchanged 58.1.3 pins; changed packages are restated below.
REVIEWED["58.1.4"] = {
  direct: {
    ...REVIEWED["58.1.3"].direct,
    expo: "~58.1.4",
    "expo-blur": "~58.0.7",
    "expo-notifications": "~58.1.12",
    "expo-router": "~58.1.1",
    "expo-updates": "~58.0.24",
  },
  packages: {
    ...REVIEWED["58.1.3"].packages,
    "node_modules/@expo/metro-config": {"version":"58.0.28","resolved":"https://registry.npmjs.org/@expo/metro-config/-/metro-config-58.0.28.tgz","integrity":"sha512-Ge8bMF3E0whyX3m7xZ5m25ttM2VR0joGrbeQgVD7C+cQPZkNSHz7bu85Hk0SNWcVNSLu0Xs2OUxQrHGjND4BkA=="},
    "node_modules/babel-preset-expo": {"version":"58.0.31","resolved":"https://registry.npmjs.org/babel-preset-expo/-/babel-preset-expo-58.0.31.tgz","integrity":"sha512-4xcK1Byef61xORm1dpEWQeK4OyVUEO5eu56Rl2BfZe/lE5R2D7GSQCpH6J5icWvdfWP0o19Yrs3Mg9qmTjjtJg=="},
    "node_modules/expo": {"version":"58.1.4","resolved":"https://registry.npmjs.org/expo/-/expo-58.1.4.tgz","integrity":"sha512-I0Ou4jhkz/8w/wrhFnJgyHLSjiAXOrkGnE8d37FuOKLl2BgZXjLYBOxD3h2XEwGvFgaasUeJXdKGS3vjyuMACQ=="},
    "node_modules/expo-blur": {"version":"58.0.7","resolved":"https://registry.npmjs.org/expo-blur/-/expo-blur-58.0.7.tgz","integrity":"sha512-QOgYIEPS5s9csY3//E2Q1TQWiFvjfRyGRqTh70Gy/niPP2SFs9NJX2czS+5aNXLSwUvJ4MA22D4SJPVPcC5kJg=="},
    "node_modules/expo-modules-core": {"version":"58.2.3","resolved":"https://registry.npmjs.org/expo-modules-core/-/expo-modules-core-58.2.3.tgz","integrity":"sha512-RJj5y/2KRWsJyW0wrNOpk1lTiiEvPs6TvyR9M5kocODpvW415H9pH2plH0ceTXxMQtRurQoAFxIQEvRngF1k5g=="},
    "node_modules/expo-notifications": {"version":"58.1.12","resolved":"https://registry.npmjs.org/expo-notifications/-/expo-notifications-58.1.12.tgz","integrity":"sha512-RGl31pNb7C1mBzXc8XXx4jb5RDU7b6VfL3cO8Uc1aIQ7AyxE3F0K6F19fZWmXsyZEkZiPDiUbtY1Lw/lRp2Kxg=="},
    "node_modules/expo-router": {"version":"58.1.1","resolved":"https://registry.npmjs.org/expo-router/-/expo-router-58.1.1.tgz","integrity":"sha512-qYfvk1XHFqcMFcSXg7WrAKTowuJAhjptG7PfTdda+Xn5HbzF0UWocCOrDXhxyi+wg4aVhZFpFzolwwblS7Czeg=="},
    "node_modules/expo-server": {"version":"58.1.2","resolved":"https://registry.npmjs.org/expo-server/-/expo-server-58.1.2.tgz","integrity":"sha512-scpiqNAaRtWYfLIgRPECPg5qsclbLZrdGyVCZH7yFZPZBA1jEwxswyOqo6cNUlr0kfjL/4RpENldrvxYqvrJIg=="},
    "node_modules/expo-updates": {"version":"58.0.24","resolved":"https://registry.npmjs.org/expo-updates/-/expo-updates-58.0.24.tgz","integrity":"sha512-7ii//10yE6GGwsr9V2pRS17wQyYiHJq7UoLh6+gbwbWqMSz/r+y8eq31MjZfYoB/n1cO0zkRR+kGKOshMc8vLw=="},
    "node_modules/@react-native/asset-utils": {"version":"0.88.2","resolved":"https://registry.npmjs.org/@react-native/asset-utils/-/asset-utils-0.88.2.tgz","integrity":"sha512-pgCxATgFs5rR7f61ZluwEIW4WDc3qH9HlFqY9NxBO02SgoO9pfhMG/RmDu3TlVLprsfXGLb5hStbd2VEnnARCg=="},
    "node_modules/expo/node_modules/@expo/cli": {"version":"58.1.26","resolved":"https://registry.npmjs.org/@expo/cli/-/cli-58.1.26.tgz","integrity":"sha512-RjJS4DdZyaZUYOuukWvIYM4eJxZoRwjpBk+L7yGex70VBuOeaCMKz4aGaUF5VcNKi9X8ePksRMcMbt7HmolkQg=="},
    "node_modules/expo/node_modules/@expo/cli/node_modules/@expo/router-server": {"version":"58.0.28","resolved":"https://registry.npmjs.org/@expo/router-server/-/router-server-58.0.28.tgz","integrity":"sha512-KdXO7HE7LGKeiMgssfI//WnbfqVaPkQtREt+5oI5JodlhG74gvqPZ7Jv22LAJkBndLVK+mdQnf2ebDtusLZirg=="},
  },
  templateSha256: "ae6ee819dd6d59016ff37668b2f393603691959b5063184e76a82883a84e0d56",
};

// Expo 58.1.5 official template 58.0.41; same 60 members and unchanged native host factory.
// Removed nested Metro records are hoisted; absentPaths prevents mixed layouts.
const packages5815 = { ...REVIEWED['58.1.4'].packages };
for (const path of [
  "node_modules/@expo/metro/node_modules/metro",
  "node_modules/@expo/metro/node_modules/metro-babel-transformer",
  "node_modules/@expo/metro/node_modules/metro-cache-key",
  "node_modules/@expo/metro/node_modules/metro-file-map",
  "node_modules/@expo/metro/node_modules/metro-minify-terser",
  "node_modules/@expo/metro/node_modules/metro-transform-plugins",
  "node_modules/@expo/metro/node_modules/metro-transform-worker",
  "node_modules/expo-modules-core"
]) delete packages5815[path];
Object.assign(packages5815, {
  "node_modules/@expo/config": {
    "version": "58.0.14",
    "resolved": "https://registry.npmjs.org/@expo/config/-/config-58.0.14.tgz",
    "integrity": "sha512-obHJsFEAtP7YrYejG5Q+YoGHymLuUGUGqMitjVtYhPHVB+L4l9+qYxCaHfm7ZfXEBY+BE4OLDEIU6pWSwYITJg=="
  },
  "node_modules/@expo/config-plugins": {
    "version": "58.0.15",
    "resolved": "https://registry.npmjs.org/@expo/config-plugins/-/config-plugins-58.0.15.tgz",
    "integrity": "sha512-la0F9EAxsew/JssBVYqZyryYkBNHl7V40NBlOrL8oKFVTN6KnF5vlcY46Rg9jZyXWk+fc423hI1xJFN9nZpKwg=="
  },
  "node_modules/@expo/local-build-cache-provider": {
    "version": "58.0.14",
    "resolved": "https://registry.npmjs.org/@expo/local-build-cache-provider/-/local-build-cache-provider-58.0.14.tgz",
    "integrity": "sha512-blree60hf1B0MW7pNtOBuKVozJP05DdyD8snzVC4FbxYj1G6XMGayGhEoYq/KziK5t7EdR2KO8dtvCOD+PGX8A=="
  },
  "node_modules/@expo/metro-config": {
    "version": "58.0.29",
    "resolved": "https://registry.npmjs.org/@expo/metro-config/-/metro-config-58.0.29.tgz",
    "integrity": "sha512-M3Za4KePkkvGl8wIk8xXMYzEG8o6lQ6b4qO7x8infNBTQAZ93UEM8jFS1akJykQsuHbXQaiEnCgx4Ogvz2ZWuw=="
  },
  "node_modules/@expo/plist": {
    "version": "0.10.3",
    "resolved": "https://registry.npmjs.org/@expo/plist/-/plist-0.10.3.tgz",
    "integrity": "sha512-gzjViMC/vfSt4UCyATZ1pyGziEFRofN51Ra0I/UwI7FL08dLtfqiW67e1UF1G11jP6B+j45KIgw9hU56xAMTpQ=="
  },
  "node_modules/@expo/prebuild-config": {
    "version": "58.0.22",
    "resolved": "https://registry.npmjs.org/@expo/prebuild-config/-/prebuild-config-58.0.22.tgz",
    "integrity": "sha512-RwmC2LiX4os2stj/VqwVMgE7XixjrBYJk1hANQsjtkQsy2eFccqMgKaUlQ1vrYU5mOdT31y8C/jvmOtsbU8A1w=="
  },
  "node_modules/babel-preset-expo": {
    "version": "58.0.32",
    "resolved": "https://registry.npmjs.org/babel-preset-expo/-/babel-preset-expo-58.0.32.tgz",
    "integrity": "sha512-3UL7Ycth5Z4r6JcpMFRPZwr6Q6yRaZPQ6NZDO6kkc0YiZoJ7y7lGMnmQ2s+Fno5w6aG42sqJdIAOKe6lbBFSIQ=="
  },
  "node_modules/expo": {
    "version": "58.1.5",
    "resolved": "https://registry.npmjs.org/expo/-/expo-58.1.5.tgz",
    "integrity": "sha512-vYxFVvTqlrVqWT2scyO9j2WHxRDIJoJ223puF88Q3CbhSoblrUHBrn9VYGT6vd5hjDvdN4OLCqk+HZvA3OrT9g=="
  },
  "node_modules/expo-linking": {
    "version": "58.0.18",
    "resolved": "https://registry.npmjs.org/expo-linking/-/expo-linking-58.0.18.tgz",
    "integrity": "sha512-dx0Ddm8DrpMw4iQ1LgCyJeHZdtTr6Gk2XUEerU0cTg9uSZB7Qr1qiiY/qSNIP2xn7YHfINkrTGM+CO+2LWVqOQ=="
  },
  "node_modules/expo-modules-autolinking": {
    "version": "58.1.1",
    "resolved": "https://registry.npmjs.org/expo-modules-autolinking/-/expo-modules-autolinking-58.1.1.tgz",
    "integrity": "sha512-umoAZ5GlzkJvGYzbbyJjjkGmCknvsOiqgIue24wVjvdfxS1TdaTP5u9cMG/8zP6w/jShqz/MZvY9L2F+Bundqw=="
  },
  "node_modules/expo-router": {
    "version": "58.1.2",
    "resolved": "https://registry.npmjs.org/expo-router/-/expo-router-58.1.2.tgz",
    "integrity": "sha512-ck8O32DJ1h4z3CZSGxw5R4kmP4HlEZUqbKXyxIhzby5se+OpDo6tIkwuy0y2TJH8r7u0F01rwB1zYQx0HqXaRw=="
  },
  "node_modules/expo-splash-screen": {
    "version": "58.0.16",
    "resolved": "https://registry.npmjs.org/expo-splash-screen/-/expo-splash-screen-58.0.16.tgz",
    "integrity": "sha512-CJhjQ9Qlu3PwV7E0T4ehrvKnSNLsIeMe2vZFd/NkqiEZuRd6l5tFjhxG83kccsqOLVToQPk8txpyBidHTHYCXg=="
  },
  "node_modules/expo-sqlite": {
    "version": "58.0.20",
    "resolved": "https://registry.npmjs.org/expo-sqlite/-/expo-sqlite-58.0.20.tgz",
    "integrity": "sha512-78ERmsx81Ckxk+RWbjQp/01u0zdeFMZwwvOjDzcRZL3qp4kksD5cYMUzxk1czZZtiPo7e8NEfrl7weLNpwqvLQ=="
  },
  "node_modules/expo-updates": {
    "version": "58.0.25",
    "resolved": "https://registry.npmjs.org/expo-updates/-/expo-updates-58.0.25.tgz",
    "integrity": "sha512-ug2uv17Gs9M0a+GzS0VjYRIiO6Zx71Ectcs2n/bahar2/cIgONlQYG7RdqbVy1F4qMtgYy+BXjYDecjBlYAyTQ=="
  },
  "node_modules/expo/node_modules/@expo/cli": {
    "version": "58.1.27",
    "resolved": "https://registry.npmjs.org/@expo/cli/-/cli-58.1.27.tgz",
    "integrity": "sha512-toeA/NxUA4BoWAHNY8+DshOSxmMNHEMpCUqA3c1TLYwmBqgeN5AKnCSzIRSRshqfAOQ+FrCgCFJ4R+Jq1WrmeA=="
  },
  "node_modules/expo/node_modules/expo-modules-core": {
    "version": "58.2.4",
    "resolved": "https://registry.npmjs.org/expo-modules-core/-/expo-modules-core-58.2.4.tgz",
    "integrity": "sha512-0KVWlRpXLfG0qIfKfVGsSDjfFJPh9HpynSlqufip2U6m8EkJSYy7W8R0w6x7eBfI7ePLPkpyrTXH3+3J3Un7fA=="
  },
  "node_modules/metro": {
    "version": "0.88.2",
    "resolved": "https://registry.npmjs.org/metro/-/metro-0.88.2.tgz",
    "integrity": "sha512-50zgYtEdV4R9XSn5zbfM/BWrbtQLcpj6Bhp73duORlgJzHX3LDkNwQylFPV2XopZXzBOsT046vkcoPP9dJcEAA=="
  },
  "node_modules/metro-babel-transformer": {
    "version": "0.88.2",
    "resolved": "https://registry.npmjs.org/metro-babel-transformer/-/metro-babel-transformer-0.88.2.tgz",
    "integrity": "sha512-Q5S8vRsdwpR35oAkcjxE2NZxXrYIBJPSKq7uptPn/YdG7iKD+QmN5rglFHr7dtGuRBEEimWya3uSuyULd+3nDg=="
  },
  "node_modules/metro-cache-key": {
    "version": "0.88.2",
    "resolved": "https://registry.npmjs.org/metro-cache-key/-/metro-cache-key-0.88.2.tgz",
    "integrity": "sha512-rqFt47fvKPVFUDqxB+8vZV7nuqzLSTJWl56iJ9QMCENszWl2f5ff7jmnxH4hOXb88Zff1N+jnCaD71MiX1gM8Q=="
  },
  "node_modules/metro-file-map": {
    "version": "0.88.2",
    "resolved": "https://registry.npmjs.org/metro-file-map/-/metro-file-map-0.88.2.tgz",
    "integrity": "sha512-0xE0q8zfhq7XBAOCLLLD1TQe+OSkpelbehUf/8n4oqKkPwaCuWNJ4NAgbAqgndOLFZEHZwxZlHSY0ngqJ+ztrw=="
  },
  "node_modules/metro-minify-terser": {
    "version": "0.88.2",
    "resolved": "https://registry.npmjs.org/metro-minify-terser/-/metro-minify-terser-0.88.2.tgz",
    "integrity": "sha512-kEg8oDKeIUBbnctNpzcnr4PhkIdQE/McTDGZpnjQ622GkacSKjcYmYkfhymNCklciv38ov/f2nqndZrqvf61cg=="
  },
  "node_modules/metro-transform-plugins": {
    "version": "0.88.2",
    "resolved": "https://registry.npmjs.org/metro-transform-plugins/-/metro-transform-plugins-0.88.2.tgz",
    "integrity": "sha512-kSqMCcHZUMnZezb9vmM0Foyaok25/ORgjgcDbxqLRbGNG2GHMB5oislVKk7KPXqVL9qp4TZv0/hr8aaw0t+5Pg=="
  },
  "node_modules/metro-transform-worker": {
    "version": "0.88.2",
    "resolved": "https://registry.npmjs.org/metro-transform-worker/-/metro-transform-worker-0.88.2.tgz",
    "integrity": "sha512-JCa1rvoNMxIImuphXCEDX4gMD9H++AqrMg6lE+S5zRWZ4c1yyzmi5rEyahi1OBwHfNqerpP958+uAgqphnrLFg=="
  },
  "node_modules/react-native-gesture-handler": {
    "version": "3.5.1",
    "resolved": "https://registry.npmjs.org/react-native-gesture-handler/-/react-native-gesture-handler-3.5.1.tgz",
    "integrity": "sha512-2zkQx6LSoYX8Bvw/TM+E5VoCjrH6i7xaaZoK8lASinZy57JbGFf6UYNjwt/57crefvGoqwX5oXIZiHeZ4QlAqg=="
  },
  "node_modules/react-native-reanimated": {
    "version": "4.8.1",
    "resolved": "https://registry.npmjs.org/react-native-reanimated/-/react-native-reanimated-4.8.1.tgz",
    "integrity": "sha512-QIyIixleMgdbM7+ZuEUlh6YPmfkszFxJ5TN14jXVNoqI6U5tgdH2AirTldnaMvYO/DUTLoySSL7FYxuFAPqElA=="
  },
  "node_modules/react-native-worklets": {
    "version": "0.14.2",
    "resolved": "https://registry.npmjs.org/react-native-worklets/-/react-native-worklets-0.14.2.tgz",
    "integrity": "sha512-BQql/FhHiL0SsbwGd9y2lU0uk5ijDiGWcyIxSCAjVgWigRY5vHIPe5QHDN6BYiS4uu9rEk8BJahVUDBZrW4Bsw=="
  }
});
REVIEWED['58.1.5'] = {
  direct: { ...REVIEWED['58.1.4'].direct,
    "expo": "~58.1.5",
    "expo-linking": "~58.0.18",
    "expo-router": "~58.1.2",
    "expo-splash-screen": "~58.0.16",
    "expo-sqlite": "~58.0.20",
    "expo-updates": "~58.0.25",
  },
  packages: packages5815,
  absentPaths: ["node_modules/@expo/metro/node_modules/metro","node_modules/@expo/metro/node_modules/metro-babel-transformer","node_modules/@expo/metro/node_modules/metro-cache-key","node_modules/@expo/metro/node_modules/metro-file-map","node_modules/@expo/metro/node_modules/metro-minify-terser","node_modules/@expo/metro/node_modules/metro-transform-plugins","node_modules/@expo/metro/node_modules/metro-transform-worker","node_modules/expo-modules-core"],
  templateSha256: '0b7fdf04360bd8308ce8c5247e02c52b3cf34d1dd3366262a6a1be4920a84217'
};

export const EXPO_HOST_FACTORY_PATH = 'node_modules/expo/android/src/main/java/expo/modules/ExpoReactHostFactory.kt';
export const EXPO_HOST_FACTORY_SHA256 = '559ff74e536599c5a863822bb543766097b9faab01cf6fa876cbcefb426d5430';
function freeze(value) {
  for (const child of Object.values(value)) if (child && typeof child === 'object') freeze(child);
  return Object.freeze(value);
}
export const NATIVE_BASELINES = freeze(Object.fromEntries(Object.entries(REVIEWED).map(([expo, baseline]) =>
  [expo, { ...baseline, expo, packages: { ...COMMON, ...baseline.packages } }])));

/** Exact tuples, not a semver range or a Cartesian product of versions.
 * SRI and registry tarball identity stay bound to each reviewed package. */
export function selectNativeBaseline(lock) {
  const version = lock?.packages?.['node_modules/expo']?.version;
  const baseline = typeof version === 'string' && Object.hasOwn(NATIVE_BASELINES, version) ? NATIVE_BASELINES[version] : null;
  if (!baseline) throw Error('Unsupported locked native baseline: expo');
  for (const [name, range] of Object.entries(baseline.direct))
    if (lock.packages['']?.dependencies?.[name] !== range) throw Error('Unsupported native dependency combination: ' + name);
  for (const [path, expected] of Object.entries(baseline.packages)) {
    const actual = lock.packages[path];
    if (!actual || ['version', 'resolved', 'integrity'].some(key => actual[key] !== expected[key]))
      throw Error('Unsupported locked native baseline: ' + path);
  }
  for (const path of baseline.absentPaths ?? [])
    if (Object.hasOwn(lock.packages, path)) throw Error('Unsupported mixed native baseline: ' + path);
  return baseline;
}

/** Called by trusted preparation, compiler and final verifier. Reading JSON and
 * bytes is intentional; no selected app module is imported for admission. */
export function verifyInstalledNativeBaseline(lock, read) {
  const baseline = selectNativeBaseline(lock);
  for (const [path, expected] of Object.entries(baseline.packages))
    if (JSON.parse(read(path + '/package.json')).version !== expected.version)
      throw Error('Installed native baseline mismatch: ' + path);
  if (createHash('sha256').update(read(EXPO_HOST_FACTORY_PATH)).digest('hex') !== EXPO_HOST_FACTORY_SHA256)
    throw Error('Unreviewed Expo native host factory.');
  return baseline;
}
export function verifyNativeTemplate(baseline, bytes) {
  if (NATIVE_BASELINES[baseline?.expo] !== baseline ||
      createHash('sha256').update(bytes).digest('hex') !== baseline.templateSha256)
    throw Error('Unreviewed Expo native template.');
}
