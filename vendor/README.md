Local Hatcher shared prerelease built from the matching feat/founders-dec26 branch with npm run build and npm pack --ignore-scripts. This keeps local builds reproducible until the registry release. Switch back to the published package and regenerate the lockfile together.

## Solana account integers

The private package in `solana-layout-integers/` replaces the native bigint-buffer dependency for @solana/buffer-layout-utils (GHSA-3gc7-fjrx-p6mg). It handles unsigned layout fields up to 256 bits using JavaScript BigInt, with no build scripts or native addon. Repack from that directory with `npm pack --ignore-scripts --pack-destination ..` after bumping the version, then update the root file dependency and lockfile. The layout tests check the installed code against this source. Revisit when the upstream library removes the vulnerable dependency.
