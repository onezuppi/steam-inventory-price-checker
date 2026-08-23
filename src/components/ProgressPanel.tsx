import { Badge, Button, Group, Progress, Stack, Text, Title } from "@mantine/core";
import React from "react";
import type { ProgressFrame } from "../types/models";

interface ProgressPanelProps {
  progress: ProgressFrame | null;
  onStart: () => void;
  busy: boolean;
}

const ProgressPanel: React.FC<ProgressPanelProps> = ({ progress, onStart, busy }) => {
  const inventoryRatio = progress?.totalAccounts ? progress.completedAccounts / progress.totalAccounts : 0;
  const pricingRatio = progress?.totalItems ? progress.processedItems / progress.totalItems : 0;

  return (
    <Stack spacing="md">
      <Group position="apart">
        <Title order={3}>Collection progress</Title>
        <Button onClick={onStart} loading={busy}>
          Start collection
        </Button>
      </Group>
      <Group spacing="xs">
        <Text weight={600}>Stage:</Text>
        <Badge color="cyan">{progress?.stage ?? "idle"}</Badge>
        <Text color="dimmed">{progress?.message ?? "Waiting for action"}</Text>
      </Group>
      <Stack spacing="xs">
        <Group position="apart">
          <Text size="sm">
            Inventory ({progress?.completedAccounts ?? 0}/{progress?.totalAccounts ?? 0})
          </Text>
          <Text size="sm" color="dimmed">
            {(inventoryRatio * 100).toFixed(0)}%
          </Text>
        </Group>
        <Progress value={inventoryRatio * 100} size="xl" radius="xl" />
        <Group position="apart">
          <Text size="sm">
            Pricing ({progress?.processedItems ?? 0}/{progress?.totalItems ?? 0})
          </Text>
          <Text size="sm" color="dimmed">
            {(pricingRatio * 100).toFixed(0)}%
          </Text>
        </Group>
        <Progress value={pricingRatio * 100} size="xl" radius="xl" color="teal" />
      </Stack>
      {progress?.errors?.length ? (
        <Stack>
          <Text size="sm" weight={600}>
            Errors
          </Text>
          {progress.errors.map((error, index) => (
            <Text key={index} size="xs" color="orange">
              {error}
            </Text>
          ))}
        </Stack>
      ) : null}
    </Stack>
  );
};

export default ProgressPanel;
