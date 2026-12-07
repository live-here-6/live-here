package com.livehere.backend.global.common;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Supplier;

/**
 * 외부 API를 동시에 부를 때 쓴다. 공용 ForkJoinPool(코어 수 - 1, 2코어 서버면 1개)은 쓰지 않고,
 * 응답을 기다리는 동안 플랫폼 스레드를 잡지 않도록 가상 스레드에서 돌린다
 */
public final class Parallel {
    private static final ExecutorService EXECUTOR = Executors.newVirtualThreadPerTaskExecutor();

    private Parallel() {
    }

    public static <T> CompletableFuture<T> start(Supplier<T> task) {
        return CompletableFuture.supplyAsync(task, EXECUTOR);
    }

    /** CompletionException을 벗겨 원래 예외를 던진다. 그래야 순차 호출 때와 같은 400/500 응답이 나간다 */
    public static <T> T join(CompletableFuture<T> future) {
        try {
            return future.join();
        } catch (CompletionException exception) {
            if (exception.getCause() instanceof RuntimeException cause) {
                throw cause;
            }
            if (exception.getCause() instanceof Error cause) {
                throw cause;
            }
            throw exception;
        }
    }
}
