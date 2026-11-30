import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { StatusCodes } from 'http-status-codes'

import { useFetch } from '../../hooks/useFetch'
import * as itemsService from '../../services/items.service'

export const itemKeys = {
  all: ['items'],
  list: (params) => ['items', 'list', params],
  mine: (filters = {}) => ['items', 'mine', filters],
  detail: (id) => ['items', 'detail', String(id)],
}

export function useItems(params) {
  return useFetch({
    queryKey: itemKeys.list(params),
    queryFn: ({ signal }) => itemsService.listItems({ ...params, signal }),
    placeholderData: keepPreviousData,
  })
}

export function useMyItems({ category, status, enabled = true } = {}) {
  const filters = { category, status }
  return useFetch({
    queryKey: itemKeys.mine(filters),
    queryFn: ({ signal }) => itemsService.listMyItems({ ...filters, signal }),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useItem(id) {
  return useFetch({
    queryKey: itemKeys.detail(id),
    queryFn: ({ signal }) => itemsService.getItemById(id, { signal }),
    retry: (count, error) =>
      error?.status !== StatusCodes.NOT_FOUND && count < 2,
  })
}

export function useCreateItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload) => itemsService.createItem(payload),
    onSuccess: (item) => {
      queryClient.setQueryData(itemKeys.detail(item.id), item)
      queryClient.invalidateQueries({ queryKey: itemKeys.all })
    },
  })
}

export function useUpdateItem(id) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload) => itemsService.updateItem(id, payload),
    onSuccess: (item) => {
      queryClient.setQueryData(itemKeys.detail(item.id), item)
      queryClient.invalidateQueries({ queryKey: itemKeys.all })
    },
  })
}

export function useDeleteItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id) => itemsService.deleteItem(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: itemKeys.detail(id) })
      queryClient.invalidateQueries({ queryKey: itemKeys.all })
    },
  })
}
