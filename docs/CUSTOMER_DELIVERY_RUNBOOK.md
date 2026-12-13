# Padstow customer delivery runbook

## Boundary

This application is the customer monitoring interface. It does not contain FutureScaping Studios, draft selectors, processing tools, or raw survey data. Scan 7 remains unavailable unless a reviewed delivery contract is explicitly activated.

## Production configuration

- Keep the existing Render service, URL, user-access store and current environment values.
- Set `NODE_ENV=production` and leave `LOCAL_AUTH_BYPASS` unset.
- Keep Render's supplied `PORT`; the server listens on `0.0.0.0`.
- Add `PADSTOW_CUSTOMER_DELIVERY_ROOT=/var/data/padstow/customer-delivery` only at the approved cutover.
- Configure `/health` as the Render health-check path at the approved cutover.

## Disk layout

```text
/var/data/access-users.json                         # existing; never replace
/var/data/padstow/customer-delivery/
  active-release.json                                # small atomic pointer
  releases/<release-id>/
    delivery-contract.json                           # immutable checksum-verified contract
    assets/...                                       # customer-approved deliverables only
```

`active-release.json` contains only the release ID and the SHA-256 of its `delivery-contract.json`. The service rejects the pointer unless the contract is technically passed, scientifically approved and customer published. It also verifies every requested asset checksum before serving it.

## Staging and activation

1. Produce a delivery contract from the review-approved outputs only. It must include customer survey metadata, capture dates, area overrides, approved overview content and the individual output records.
2. Copy the immutable release directory to `/var/data/padstow/customer-delivery/releases/<release-id>.staging`; verify its manifest, every file size and every SHA-256 there.
3. Rename the verified staging directory to `/var/data/padstow/customer-delivery/releases/<release-id>`.
4. Preserve a dated copy of the existing `active-release.json`, if present.
5. Write the new `active-release.json` atomically. This is the only action that makes the approved release visible to the customer app.
6. Verify `/health`, sign in with an existing customer account, and check all areas before announcing the release.

## Rollback

1. Restore the previous saved `active-release.json`; if no prior customer release existed, remove the pointer so the app automatically serves the existing Scan 6 baseline.
2. Verify the customer session and `Scan 6` selection immediately.
3. If the application build itself must be reverted, use the existing Render deployment `dep-dbpo2bu417fc73d4m2vg` (commit `7518a4426a799e665301320fee97de8b17118cf7`) or its known-good successor, then re-verify the health endpoint and authenticated baseline.
4. Restore the previous Render environment configuration only from its recorded keys/values; do not reconstruct or expose secret values. Render deployment rollback does not itself revert persistent-disk pointers or environment configuration.

The versioned release directories are retained for audit and rollback. Never delete a prior directory during cutover.
