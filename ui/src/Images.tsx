import CloudOutlined from "@mui/icons-material/CloudOutlined";
import ContentCopyOutlined from "@mui/icons-material/ContentCopyOutlined";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import Search from "@mui/icons-material/Search";
import Storage from "@mui/icons-material/Storage";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { client, copyToClipboard, localReferences } from "./desktop";
import { filterImages, type Image, imageReference, visibleVersions } from "./packages";
import { pullImage } from "./pull";

const batchSize = 100;

interface Props {
  images: Image[];
  cached: boolean;
  active: boolean;
  path: string;
  group: boolean;
  digestOnly: boolean;
}

export function Images({ images, path, group, digestOnly, cached, active }: Props) {
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [limit, setLimit] = useState(batchSize);
  const [expanded, setExpanded] = useState(new Set<string>());
  const [local, setLocal] = useState<Set<string>>();
  const [progress, setProgress] = useState<Record<string, number>>({});
  const inventory = useRef(0);
  const rows = useMemo(
    () => filterImages(images, name.trim(), tag.trim(), group, path),
    [images, name, tag, group, path],
  );
  const { visible, toggles } = useMemo(
    () =>
      group
        ? visibleVersions(rows, expanded)
        : { visible: rows, toggles: new Map<Image, number>() },
    [rows, group, expanded],
  );

  // Docker may update several tag and digest aliases in one operation.
  const refreshLocal = useCallback(async () => {
    if (!active || !client || !images.length) return;
    const request = ++inventory.current;
    try {
      const refs = await localReferences();
      if (request === inventory.current) setLocal(refs);
    } catch {
      if (request === inventory.current) {
        setLocal(undefined);
        client.desktopUI.toast.error("Couldn't list local Docker images.");
      }
    }
  }, [active, images]);

  useEffect(() => {
    void refreshLocal();
    window.addEventListener("focus", refreshLocal);
    return () => {
      window.removeEventListener("focus", refreshLocal);
      inventory.current++;
    };
  }, [refreshLocal]);

  async function changeImage(reference: string, command: "pull" | "rmi") {
    if (!client || reference in progress) return;
    const update = (value: number) => setProgress((prev) => ({ ...prev, [reference]: value }));
    update(0);
    try {
      if (command === "pull") {
        await pullImage(client.docker, reference, update);
      } else {
        const result = await client.docker.cli.exec("rmi", [reference]);
        if (result.code || result.killed || result.signal) throw new Error();
      }
      client.desktopUI.toast.success(
        command === "pull" ? `Pulled ${reference}` : `Removed ${reference} locally`,
      );
    } catch {
      client.desktopUI.toast.error(
        command === "pull"
          ? `Couldn't pull ${reference}. Check your Docker login.`
          : `Couldn't remove ${reference} locally.`,
      );
    } finally {
      setProgress((prev) => {
        const next = { ...prev };
        delete next[reference];
        return next;
      });
      void refreshLocal();
    }
  }

  function filterTag(value: string) {
    setTag(value);
    setLimit(batchSize);
  }

  if (!images.length) return <Typography>This repository has no Docker images.</Typography>;

  return (
    <Stack component="section" spacing={2}>
      <Stack direction="row" alignItems="center" gap={1}>
        <Typography component="h2" variant="subtitle1" sx={{ overflowWrap: "anywhere" }}>
          {path}
        </Typography>
        <Chip size="small" label={rows.length} />
        {cached && <Chip size="small" variant="outlined" label="Cached" />}
      </Stack>
      <Stack direction="row" gap={1.5} flexWrap="wrap">
        <TextField
          type="search"
          size="small"
          placeholder="Search by name, repository or digest"
          sx={{ flex: "2 1 240px" }}
          slotProps={{
            htmlInput: { "aria-label": "Search by name, repository or digest" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setLimit(batchSize);
          }}
        />
        <TextField
          type="search"
          size="small"
          label="Exact tag"
          sx={{ flex: "1 1 150px" }}
          value={tag}
          onChange={(e) => filterTag(e.target.value)}
        />
      </Stack>
      {!rows.length ? (
        <Typography color="text.secondary">No images match these filters.</Typography>
      ) : (
        <Table
          size="small"
          stickyHeader
          aria-label="Cloudsmith images"
          sx={{
            tableLayout: "fixed",
            fontVariantNumeric: "tabular-nums",
            "& td, & th": { px: 1.5 },
            "& td": { py: 1, overflowWrap: "anywhere" },
            "& th": { color: "text.secondary" },
            "& thead th": { top: "var(--toolbar-height)" },
            "& code": { fontFamily: "ui-monospace, Menlo, Consolas, monospace" },
            "@media (max-width: 760px)": {
              "&, & tbody": { display: "block" },
              "& thead": { display: "none" },
              "& tr": {
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) auto",
                alignItems: "center",
                py: 1,
                borderTop: 1,
                borderColor: "divider",
              },
              "& td": { border: 0, px: 0, py: 0.5 },
              "& td:nth-of-type(2), & td:nth-of-type(4)": { gridColumn: 1 },
              "& td:nth-of-type(3)": { gridArea: "1 / 2", textAlign: "right" },
              "& td:last-child": { gridArea: "3 / 2" },
            },
          }}
        >
          <TableHead>
            <TableRow>
              <TableCell sx={{ width: "24%" }}>Image</TableCell>
              <TableCell>Tags</TableCell>
              <TableCell sx={{ width: "18%" }}>Architecture / type</TableCell>
              <TableCell sx={{ width: "13rem" }}>Pull reference</TableCell>
              <TableCell sx={{ width: 128 }}>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.slice(0, limit).map((row, i) => {
              const ref = imageReference(path, row, tag.trim(), digestOnly);
              const reference = ref?.reference ?? "";
              const suffix = ref?.suffix;
              const percent = progress[reference];
              const isLocal = local?.has(reference);
              const remaining = toggles.get(row);
              return (
                <TableRow hover key={`${row.name}@${row.digest || row.tags[0]}`}>
                  <TableCell>
                    <Stack direction="row" gap={1} alignItems="center">
                      {ref && local && (
                        <Tooltip title={isLocal ? "Available locally" : "Remote in Cloudsmith"}>
                          {isLocal ? (
                            <Storage
                              color="primary"
                              fontSize="small"
                              titleAccess="Available locally"
                            />
                          ) : (
                            <CloudOutlined
                              color="action"
                              fontSize="small"
                              titleAccess="Remote in Cloudsmith"
                            />
                          )}
                        </Tooltip>
                      )}
                      <Box sx={{ minWidth: 0 }}>
                        {(!group || visible[i - 1]?.name !== row.name) && (
                          <strong title={row.name}>{row.displayName || row.name}</strong>
                        )}
                        {row.digest && (
                          <Typography
                            component="code"
                            display="block"
                            variant="caption"
                            color="text.secondary"
                            noWrap
                            title={row.digest}
                          >
                            {row.digest.slice(7, 19)}
                          </Typography>
                        )}
                        {remaining !== undefined && (
                          <Button
                            size="small"
                            sx={{ p: 0, minWidth: 0 }}
                            aria-expanded={remaining === 0}
                            aria-label={
                              remaining
                                ? `See more versions of ${row.name}`
                                : `Show fewer versions of ${row.name}`
                            }
                            onClick={() => {
                              const next = new Set(expanded);
                              if (remaining) next.add(row.name);
                              else next.delete(row.name);
                              setExpanded(next);
                            }}
                          >
                            {remaining ? `See more (${remaining})` : "Show less"}
                          </Button>
                        )}
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" gap={0.5} flexWrap="wrap">
                      {row.labels.length
                        ? [...new Set(row.labels)].map((label) => (
                            <Chip
                              key={label}
                              size="small"
                              label={<code>{label}</code>}
                              color={tag.trim() === label ? "primary" : "default"}
                              title={`Filter by ${label}`}
                              sx={{ borderRadius: 1, maxWidth: "100%" }}
                              onClick={() => filterTag(tag.trim() === label ? "" : label)}
                            />
                          ))
                        : "—"}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    {row.architectures.join(", ") || "—"}
                    <Typography display="block" variant="caption" color="text.secondary">
                      {row.type}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {ref ? (
                      <Button
                        size="small"
                        aria-label={`Copy ${reference}`}
                        title={`Copy ${reference}`}
                        onClick={() => copyToClipboard(reference)}
                        sx={{
                          textTransform: "none",
                          justifyContent: "flex-start",
                          gap: "8px",
                          px: "10px",
                          py: "6px",
                          minWidth: 0,
                          maxWidth: "100%",
                        }}
                      >
                        <ContentCopyOutlined sx={{ fontSize: 16 }} />
                        <Box
                          component="code"
                          sx={{
                            minWidth: 0,
                            overflow: "hidden",
                            whiteSpace: "nowrap",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {suffix === row.digest ? `${suffix.slice(0, 15)}…` : suffix}
                        </Box>
                      </Button>
                    ) : (
                      "Sync for digest"
                    )}
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" alignItems="center" sx={{ width: 104, gap: "8px" }}>
                      {percent !== undefined ? (
                        <>
                          <CircularProgress
                            size={18}
                            aria-label={`Working on ${reference}`}
                            variant={percent ? "determinate" : "indeterminate"}
                            value={percent}
                          />
                          {percent > 0 && <span>{percent}%</span>}
                        </>
                      ) : (
                        ref && (
                          <>
                            <Button
                              variant="outlined"
                              size="small"
                              sx={{ width: 64, height: 32 }}
                              disabled={!client}
                              onClick={() => changeImage(reference, "pull")}
                            >
                              Pull
                            </Button>
                            {isLocal && (
                              <Tooltip
                                title={`Remove ${reference} from local Docker`}
                                describeChild
                              >
                                <IconButton
                                  aria-label="Remove"
                                  size="small"
                                  onClick={() => changeImage(reference, "rmi")}
                                  sx={{
                                    width: 32,
                                    height: 32,
                                    border: 1,
                                    borderRadius: 1,
                                    borderColor: "divider",
                                    color: "text.secondary",
                                    "&:hover, &.Mui-focusVisible": {
                                      color: "error.main",
                                      borderColor: "error.main",
                                    },
                                  }}
                                >
                                  <DeleteOutline fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          </>
                        )
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {visible.length > limit && (
        <Button onClick={() => setLimit(limit + batchSize)}>
          Show more ({visible.length - limit} remaining)
        </Button>
      )}
    </Stack>
  );
}
