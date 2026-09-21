import {
  ActionIcon,
  Avatar,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Divider,
  Grid,
  Group,
  Modal,
  Progress,
  ScrollArea,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import React, { useMemo, useState } from "react";
import { useCollection } from "./hooks/useCollection";
import type { AccountStats, ItemRow } from "./types/models";

type SortKey = "name" | "amount" | "price" | "lisPrice" | "pricePercentOfSteam" | "total" | "lisTotal" | "accounts";
type RecommendationSortKey = "name" | "amount" | "lisPrice" | "pricePercentOfSteam" | "lisTotal";
type SortDirection = "asc" | "desc";

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatPercent = (value: number) => {
  if (!Number.isFinite(value)) {
    return "0.00%";
  }
  return percent.format(value / 100);
};

const App = () => {
  const {
    accounts,
    persistAccounts,
    progress,
    summary,
    selectedAccountId,
    setSelectedAccountId,
    items,
    triggerCollection,
    isCollecting,
    stats,
    refreshStats,
    refreshAccountProfiles,
    activeScanTargetId,
    scanOrderByAccountId,
  } = useCollection();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newNickname, setNewNickname] = useState("");
  const [newId64, setNewId64] = useState("");
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("total");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [recommendationSortKey, setRecommendationSortKey] = useState<RecommendationSortKey>("lisTotal");
  const [recommendationSortDirection, setRecommendationSortDirection] = useState<SortDirection>("desc");

  const statsById = useMemo(() => {
    return new Map(stats.map((row) => [row.id64, row]));
  }, [stats]);

  const accountsById = useMemo(() => {
    return new Map(accounts.map((account) => [account.id64, account]));
  }, [accounts]);

  const selectedAccount = useMemo<AccountStats | null>(() => {
    if (selectedAccountId === "all") {
      return null;
    }
    return statsById.get(selectedAccountId) || null;
  }, [selectedAccountId, statsById]);

  const activeScanTitle = useMemo(() => {
    if (!activeScanTargetId) {
      return "";
    }
    if (activeScanTargetId === "all") {
      return "all accounts";
    }
    return accounts.find((account) => account.id64 === activeScanTargetId)?.nickname || activeScanTargetId;
  }, [activeScanTargetId, accounts]);

  const sortedItems = useMemo(() => {
    const prepared = [...items];
    prepared.sort((a, b) => {
      if (sortKey === "name") {
        return a.name.localeCompare(b.name);
      }
      if (sortKey === "amount") {
        return a.amount - b.amount;
      }
      if (sortKey === "price") {
        return a.price - b.price;
      }
      if (sortKey === "lisPrice") {
        return a.lisPrice - b.lisPrice;
      }
      if (sortKey === "pricePercentOfSteam") {
        const aPercent = a.pricePercentOfSteam ?? -1;
        const bPercent = b.pricePercentOfSteam ?? -1;
        return aPercent - bPercent;
      }
      if (sortKey === "accounts") {
        return a.accountCount - b.accountCount;
      }
      if (sortKey === "lisTotal") {
        return a.lisTotal - b.lisTotal;
      }
      return a.total - b.total;
    });

    if (sortDirection === "desc") {
      prepared.reverse();
    }

    return prepared;
  }, [items, sortDirection, sortKey]);

  const topSellItems = useMemo(() => {
    const candidates = [...items]
      .filter((item) => item.lisPrice > 0)
      .sort((a, b) => b.lisTotal - a.lisTotal)
      .slice(0, 5);

    candidates.sort((a, b) => {
      if (recommendationSortKey === "name") {
        return a.name.localeCompare(b.name);
      }
      if (recommendationSortKey === "amount") {
        return a.amount - b.amount;
      }
      if (recommendationSortKey === "lisPrice") {
        return a.lisPrice - b.lisPrice;
      }
      if (recommendationSortKey === "pricePercentOfSteam") {
        return (a.pricePercentOfSteam ?? -1) - (b.pricePercentOfSteam ?? -1);
      }
      return a.lisTotal - b.lisTotal;
    });

    if (recommendationSortDirection === "desc") {
      candidates.reverse();
    }

    return candidates;
  }, [items, recommendationSortDirection, recommendationSortKey]);

  const lisPricedItemsCount = useMemo(() => {
    return items.filter((item) => item.lisPrice > 0).length;
  }, [items]);

  const formatSource = (item: ItemRow) => {
    if (item.lisPrice > 0) {
      return item.priceStale ? "LIS-SKINS (cached)" : "LIS-SKINS";
    }
    return item.priceSource || "Unknown";
  };

  const totals = useMemo(() => {
    if (selectedAccount) {
      return {
        value: selectedAccount.total_value_usd,
        changePercent: selectedAccount.change_percent,
        assets: selectedAccount.assets_count,
      };
    }

    return {
      value: summary.totalValue,
      changePercent: summary.changePercent,
      assets: summary.totalItems,
    };
  }, [selectedAccount, summary]);

  const createAccount = async () => {
    const nickname = newNickname.trim();
    const id64 = newId64.trim();

    if (!nickname || !id64) {
      setSaveError("Fill nickname and SteamID64");
      return;
    }

    if (accounts.some((account) => account.id64 === id64)) {
      setSaveError("This SteamID64 is already added");
      return;
    }

    setSaveError("");
    setIsSaving(true);
    try {
      await persistAccounts([...accounts, { nickname, id64 }]);
      refreshAccountProfiles([id64]).catch(() => {
        // non-blocking profile fetch
      });
      await refreshStats();
      setSelectedAccountId(id64);
      setNewNickname("");
      setNewId64("");
      setIsModalOpen(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Failed to save accounts");
    } finally {
      setIsSaving(false);
    }
  };

  const onSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDirection(key === "name" ? "asc" : "desc");
  };

  const onRecommendationSort = (key: RecommendationSortKey) => {
    if (recommendationSortKey === key) {
      setRecommendationSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setRecommendationSortKey(key);
    setRecommendationSortDirection(key === "name" ? "asc" : "desc");
  };

  const renderSortLabel = (
    label: string,
    key: SortKey | RecommendationSortKey,
    activeKey: SortKey | RecommendationSortKey = sortKey,
    activeDirection: SortDirection = sortDirection
  ) => {
    if (activeKey !== key) {
      return label;
    }
    return `${label} ${activeDirection === "asc" ? "^" : "v"}`;
  };

  const renderAccountRow = (id: string, title: string, row?: AccountStats) => {
    const isActive = selectedAccountId === id;
    const value = row ? currency.format(row.total_value_usd) : currency.format(summary.totalValue);
    const accountProfile = accountsById.get(id);
    const avatar = row?.avatar_url || accountProfile?.avatar_url || undefined;
    const avatarLabel = id === "all" ? "A" : (title || "?").slice(0, 1).toUpperCase();
    const queueOrder = scanOrderByAccountId[id];

    return (
      <div
        key={id}
        className={`account-row ${isActive ? "account-row-active" : ""}`}
        onClick={() => setSelectedAccountId(id)}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setSelectedAccountId(id);
          }
        }}
      >
        <Group position="apart" noWrap>
          <Group spacing="sm" noWrap>
            <Box className="avatar-wrap">
              <Avatar radius="xl" src={avatar} size={36}>
                {avatarLabel}
              </Avatar>
              {queueOrder ? (
                <Badge size="xs" color={queueOrder === 1 ? "teal" : "indigo"} className="avatar-queue-badge">
                  {queueOrder}
                </Badge>
              ) : null}
            </Box>
            <Box>
              <Text className="account-title">{title}</Text>
              {row?.steam_name || accountProfile?.steam_name ? (
                <Text size="xs" color="dimmed">
                  {row?.steam_name || accountProfile?.steam_name}
                </Text>
              ) : null}
            </Box>
          </Group>
          <Stack spacing={2} align="flex-end">
            <Text className="account-value">{value}</Text>
            {id !== "all" ? (
              <Button
                size="xs"
                compact
                variant="subtle"
                onClick={(event) => {
                  event.stopPropagation();
                  triggerCollection(id);
                }}
                loading={activeScanTargetId === id}
              >
                Scan
              </Button>
            ) : null}
          </Stack>
        </Group>
      </div>
    );
  };

  return (
    <Container size={1500} py="xl" className="app-shell">
      <Grid gutter="lg" className="layout-grid">
        <Grid.Col lg={3} md={4} sm={12}>
          <Card className="panel" p="md" radius="md">
            <Group position="apart" mb="sm">
              <Title order={4}>Accounts</Title>
              <ActionIcon variant="light" onClick={() => setIsModalOpen(true)}>
                +
              </ActionIcon>
            </Group>
            <ScrollArea className="accounts-scroll" offsetScrollbars>
              <Stack spacing="xs">
                {renderAccountRow("all", "All accounts")}
                {accounts.map((account) => renderAccountRow(account.id64, account.nickname, statsById.get(account.id64)))}
              </Stack>
            </ScrollArea>
            <Divider my="md" />
            <Stack spacing="xs">
                <Button fullWidth onClick={() => triggerCollection(selectedAccountId)} loading={isCollecting}>
                {selectedAccountId === "all" ? "Scan selected: all" : "Scan selected account"}
              </Button>
              <Button fullWidth variant="outline" onClick={() => triggerCollection("all")} disabled={isCollecting}>
                Scan all accounts
              </Button>
            </Stack>
          </Card>
        </Grid.Col>

        <Grid.Col lg={9} md={8} sm={12}>
          <Stack spacing="lg">
            <Grid>
              <Grid.Col md={4} sm={12}>
                <Card className="metric-card" p="lg" radius="md">
                  <Text color="dimmed" className="metric-label">
                    Steam value
                  </Text>
                  <Title order={2} className="metric-value">
                    {currency.format(totals.value)}
                  </Title>
                </Card>
              </Grid.Col>
              <Grid.Col md={4} sm={12}>
                <Card className="metric-card" p="lg" radius="md">
                  <Text color="dimmed" className="metric-label">
                    Change
                  </Text>
                  <Title order={2} className="metric-value">
                    {formatPercent(totals.changePercent)}
                  </Title>
                </Card>
              </Grid.Col>
              <Grid.Col md={4} sm={12}>
                <Card className="metric-card" p="lg" radius="md">
                  <Text color="dimmed" className="metric-label">
                    Items count
                  </Text>
                  <Title order={2} className="metric-value">
                    {totals.assets.toLocaleString()}
                  </Title>
                </Card>
              </Grid.Col>
            </Grid>

            <Card className="recommendation-card" p="lg" radius="md">
              <Group position="apart" align="flex-start" mb="sm">
                <Box>
                  <Title order={3}>Best candidates to sell on LIS-SKINS</Title>
                  <Text color="dimmed" size="sm">
                    Steam remains the main valuation. LIS-SKINS columns compare the possible sale price and payout.
                  </Text>
                </Box>
                <Badge color={lisPricedItemsCount ? "teal" : "orange"}>
                  {items.length ? `${lisPricedItemsCount}/${items.length} matched` : "No scan yet"}
                </Badge>
              </Group>

              {topSellItems.length ? (
                <Table striped highlightOnHover verticalSpacing="xs">
                  <thead>
                    <tr>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onRecommendationSort("name")}>
                          {renderSortLabel("Item", "name", recommendationSortKey, recommendationSortDirection)}
                        </button>
                      </th>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onRecommendationSort("amount")}>
                          {renderSortLabel("Amount", "amount", recommendationSortKey, recommendationSortDirection)}
                        </button>
                      </th>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onRecommendationSort("lisPrice")}>
                          {renderSortLabel("LIS price", "lisPrice", recommendationSortKey, recommendationSortDirection)}
                        </button>
                      </th>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onRecommendationSort("pricePercentOfSteam")}>
                          {renderSortLabel(
                            "LIS price / Steam price %",
                            "pricePercentOfSteam",
                            recommendationSortKey,
                            recommendationSortDirection
                          )}
                        </button>
                      </th>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onRecommendationSort("lisTotal")}>
                          {renderSortLabel("LIS payout", "lisTotal", recommendationSortKey, recommendationSortDirection)}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {topSellItems.map((item) => (
                      <tr key={`recommendation-${item.name}`}>
                        <td>
                          <Text weight={600}>{item.name}</Text>
                          <Text size="xs" color="dimmed">
                            {formatSource(item)}
                            {item.marketCount !== null && item.marketCount !== undefined ? ` | ${item.marketCount} listed` : ""}
                          </Text>
                        </td>
                        <td>{item.amount}</td>
                        <td>
                          <Text>{currency.format(item.lisPrice)}</Text>
                          <Text size="xs" color="dimmed">
                            Steam: {currency.format(item.steamPrice)}
                          </Text>
                        </td>
                        <td>{item.pricePercentOfSteam === null ? "-" : `${item.pricePercentOfSteam.toFixed(2)}%`}</td>
                        <td>
                          <Text weight={700} color="teal">
                            {currency.format(item.lisTotal)}
                          </Text>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ) : (
                <Text color="dimmed">
                  Scan an account to load the current LIS-SKINS price list and get a ranked sell recommendation.
                </Text>
              )}
            </Card>

            <Card className="panel" p="lg" radius="md">
              <Group position="apart" align="flex-start" mb="sm">
                <Box>
                  <Title order={3}>{selectedAccount ? selectedAccount.nickname : "All accounts - skins"}</Title>
                  <Text color="dimmed" size="sm">
                    {progress?.message || "Ready to scan"}
                  </Text>
                  {activeScanTitle ? (
                    <Text color="dimmed" size="xs">
                      Active scan: {activeScanTitle}
                    </Text>
                  ) : null}
                </Box>
                <Badge color={progress?.stage === "error" ? "red" : "cyan"}>{progress?.stage || "idle"}</Badge>
              </Group>

              <Progress
                value={
                  progress?.stage === "inventory"
                    ? ((progress.completedAccounts || 0) / Math.max(progress.totalAccounts || 1, 1)) * 100
                    : progress?.stage === "pricing"
                      ? ((progress.processedItems || 0) / Math.max(progress.totalItems || 1, 1)) * 100
                      : progress?.stage === "finished"
                        ? 100
                        : 0
                }
                size="lg"
                radius="xl"
                mb="md"
              />

              {progress?.errors?.length ? (
                <Stack spacing={4} mb="md">
                  {progress.errors.map((error, index) => (
                    <Text key={`${error}-${index}`} size="sm" color="red">
                      {error}
                    </Text>
                  ))}
                </Stack>
              ) : null}

              <ScrollArea className="items-scroll" offsetScrollbars>
                <Table striped highlightOnHover verticalSpacing="sm">
                  <thead>
                    <tr>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onSort("name")}>
                          {renderSortLabel("Item", "name")}
                        </button>
                      </th>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onSort("amount")}>
                          {renderSortLabel("Amount", "amount")}
                        </button>
                      </th>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onSort("price")}>
                          {renderSortLabel("Steam price", "price")}
                        </button>
                      </th>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onSort("lisPrice")}>
                          {renderSortLabel("LIS price", "lisPrice")}
                        </button>
                      </th>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onSort("pricePercentOfSteam")}>
                          {renderSortLabel("LIS price / Steam price %", "pricePercentOfSteam")}
                        </button>
                      </th>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onSort("total")}>
                          {renderSortLabel("Steam total", "total")}
                        </button>
                      </th>
                      <th>
                        <button className="header-sort" type="button" onClick={() => onSort("lisTotal")}>
                          {renderSortLabel("LIS total", "lisTotal")}
                        </button>
                      </th>
                      {selectedAccountId === "all" ? (
                        <th>
                          <button className="header-sort" type="button" onClick={() => onSort("accounts")}>
                            {renderSortLabel("Accounts", "accounts")}
                          </button>
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {sortedItems.map((item: ItemRow) => (
                      <tr key={item.name}>
                        <td>
                          <Text weight={600}>{item.name}</Text>
                          <Text size="xs" color={item.lisPrice > 0 ? "teal" : "dimmed"}>
                            {formatSource(item)}
                          </Text>
                        </td>
                        <td>{item.amount}</td>
                        <td>
                          <Text>{currency.format(item.price)}</Text>
                        </td>
                        <td>
                          <Text>{item.lisPrice > 0 ? currency.format(item.lisPrice) : "-"}</Text>
                          <Text size="xs" color="dimmed">
                            {item.lisPrice > 0 ? formatSource(item) : "Not listed"}
                          </Text>
                        </td>
                        <td>{item.pricePercentOfSteam === null ? "-" : `${item.pricePercentOfSteam.toFixed(2)}%`}</td>
                        <td>{currency.format(item.total)}</td>
                        <td>{item.lisTotal > 0 ? currency.format(item.lisTotal) : "-"}</td>
                        {selectedAccountId === "all" ? (
                          <td>
                            <Text weight={600}>{item.accountCount}</Text>
                            <Text size="xs" color="dimmed">
                              {item.accounts.map((entry) => `${entry.nickname} x${entry.amount}`).join(", ")}
                            </Text>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </ScrollArea>
              {sortedItems.length === 0 ? <Text color="dimmed">No data yet. Start scanning.</Text> : null}
            </Card>
          </Stack>
        </Grid.Col>
      </Grid>

      <Modal
        opened={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add account"
        centered
      >
        <Stack>
          <TextInput
            label="Nickname"
            placeholder="main account"
            value={newNickname}
            onChange={(event) => setNewNickname(event.currentTarget.value)}
          />
          <TextInput
            label="SteamID64"
            placeholder="7656119..."
            value={newId64}
            onChange={(event) => setNewId64(event.currentTarget.value)}
          />
          {saveError ? <Text color="red">{saveError}</Text> : null}
          <Button onClick={createAccount} loading={isSaving}>
            Save
          </Button>
        </Stack>
      </Modal>
    </Container>
  );
};

export default App;
