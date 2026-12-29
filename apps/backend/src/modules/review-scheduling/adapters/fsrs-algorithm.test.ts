import { describeReviewAlgorithmContract } from "../testing/review-algorithm.contract";
import { createFsrsAlgorithm } from "./fsrs-algorithm";

describeReviewAlgorithmContract("fsrs", createFsrsAlgorithm);
